// Generated from lib/*.json by build_catalog.py; do not edit directly.
globalThis.TE_MATERIAL_CATALOG = {
  "Air.json": {
    "format": "TE_2D_material",
    "version": 1,
    "referenceTemperature": 300,
    "units": {
      "rho": "kg/m^3",
      "Cp": "J/(kg K)",
      "k": "W/(m K)",
      "sigma": "S/m",
      "alpha": "V/K",
      "beta": "1/K",
      "alphaSlope": "V/K^2",
      "hall": "m^3/C",
      "nernst": "V/(K T)",
      "righiLeduc": "1/T",
      "magnetoresistance": "1/T^2"
    },
    "category": "Insulators",
    "material": {
      "name": "Air (1 atm, still)",
      "rho": 1.1614,
      "Cp": 1007,
      "k": 0.0263,
      "sigma": 1e-14,
      "alpha": 0,
      "beta": 0,
      "alphaSlope": 0,
      "color": "#46535f",
      "hall": 0,
      "nernst": 0,
      "righiLeduc": 0,
      "magnetoresistance": 0
    },
    "notes": "Dry air at 300 K and atmospheric pressure, treated as a stagnant conducting solid: convection and radiation are not modeled. Density, Cp and k are held constant (density actually varies as 1/T). sigma = 1e-14 S/m is the order of magnitude of fair-weather air conductivity near the ground, which varies with ionization, humidity and aerosols; any value this small behaves as an ideal electrical insulator in this app. alpha = 0, beta = 0 and alphaSlope = 0 are modeling assumptions. Magnetic (3D): hall, nernst, righiLeduc and magnetoresistance = 0: an insulator carries no current, so these coefficients have no effect.",
    "sources": [
      {
        "url": "https://me.psu.edu/cimbala/me405/Links/Appendix_10_11.pdf",
        "properties": "Table A.11 (abstracted from Schmidt et al., 1984): density, Cp and k at 300 K."
      },
      {
        "url": "https://nap.nationalacademies.org/read/898/chapter/5",
        "properties": "Order of magnitude of the fair-weather electrical conductivity of air near the surface (1e-14 S/m)."
      }
    ]
  },
  "Alumel.json": {
    "format": "TE_2D_material",
    "version": 1,
    "referenceTemperature": 300,
    "units": {
      "rho": "kg/m^3",
      "Cp": "J/(kg K)",
      "k": "W/(m K)",
      "sigma": "S/m",
      "alpha": "V/K",
      "beta": "1/K",
      "alphaSlope": "V/K^2",
      "hall": "m^3/C",
      "nernst": "V/(K T)",
      "righiLeduc": "1/T",
      "magnetoresistance": "1/T^2"
    },
    "category": "Alloys",
    "material": {
      "name": "Alumel (Ni95 Al-Mn-Si)",
      "rho": 8600,
      "Cp": 523,
      "k": 29.7,
      "sigma": 3403970,
      "alpha": -1.9e-05,
      "beta": 0.001876,
      "alphaSlope": 0,
      "color": "#7d93a6",
      "hall": 0,
      "nernst": 0,
      "righiLeduc": 0,
      "magnetoresistance": 0
    },
    "notes": "Negative leg of type K thermocouples. Resistivity 29 uOhm cm at 20 \u00b0C with coefficient 0.0019 1/K (20-100 \u00b0C). alpha is the 280 K value: -13.72 uV/K against platinum plus -5.28 uV/K for platinum. With Chromel it gives 39.8 uV/K, the type K sensitivity at 280 K (about 40.5 uV/K at 300 K). Alumel is ferromagnetic at 300 K. Density, Cp and k are held constant; alphaSlope = 0 is an assumption. Magnetic (3D): no checked Hall coefficient was found for this alloy, so hall, nernst, righiLeduc and magnetoresistance = 0 switch the effects off; they are not measured zeros. Enter measured values before using it in a magnetic field.",
    "sources": [
      {
        "url": "https://www.aperam.com/sites/default/files/documents/Datasheet%20Thermocouple%20type%20K.pdf",
        "properties": "Density, k, resistivity and temperature coefficient of the type K legs."
      },
      {
        "url": "https://calfinewire.com/compare/alloys/thermocouple-wire",
        "properties": "Specific heat at 20 \u00b0C."
      },
      {
        "url": "https://nvlpubs.nist.gov/nistpubs/Legacy/MONO/nbsmonograph124.pdf",
        "properties": "NBS Monograph 124: Seebeck coefficients of the thermocouple types and of their legs against platinum, up to 280 K."
      },
      {
        "url": "https://patents.google.com/patent/US8696989B2/en",
        "properties": "Table 1: Seebeck coefficient of copper (+1.83 uV/K) or platinum (-5.28 uV/K), used to convert to absolute values."
      }
    ]
  },
  "Alumina.json": {
    "format": "TE_2D_material",
    "version": 1,
    "referenceTemperature": 300,
    "units": {
      "rho": "kg/m^3",
      "Cp": "J/(kg K)",
      "k": "W/(m K)",
      "sigma": "S/m",
      "alpha": "V/K",
      "beta": "1/K",
      "alphaSlope": "V/K^2",
      "hall": "m^3/C",
      "nernst": "V/(K T)",
      "righiLeduc": "1/T",
      "magnetoresistance": "1/T^2"
    },
    "category": "Insulators",
    "material": {
      "name": "Alumina (Al2O3)",
      "rho": 3750,
      "Cp": 750,
      "k": 24,
      "sigma": 1e-12,
      "alpha": 0,
      "beta": 0,
      "alphaSlope": 0,
      "color": "#d9d4c7",
      "hall": 0,
      "nernst": 0,
      "righiLeduc": 0,
      "magnetoresistance": 0
    },
    "notes": "96% alumina substrate, the usual plate material of thermoelectric modules. Datasheet values at 25 \u00b0C are used at nominal 300 K; density, Cp and k are held constant (the same datasheet gives k halving to 12 W/(m K) at 300 \u00b0C). The datasheet specifies volume resistivity > 1e14 ohm cm at 25 \u00b0C, so sigma = 1e-12 S/m is an upper bound; any value this small behaves as an ideal electrical insulator in this app. alpha = 0 (no current flows in the insulator), beta = 0 and alphaSlope = 0 are modeling assumptions. Magnetic (3D): hall, nernst, righiLeduc and magnetoresistance = 0: an insulator carries no current, so these coefficients have no effect.",
    "sources": [
      {
        "url": "https://www.maruwa-g.com/e/products/ceramic/upfiles/alumina_01_en_1.pdf",
        "properties": "Grade HA-96-2 (96% Al2O3): bulk density 3.75 g/cm^3, thermal conductivity and specific heat at 25 \u00b0C, volume resistivity at 25 \u00b0C."
      }
    ]
  },
  "Aluminum.json": {
    "format": "TE_2D_material",
    "version": 1,
    "referenceTemperature": 300,
    "units": {
      "rho": "kg/m^3",
      "Cp": "J/(kg K)",
      "k": "W/(m K)",
      "sigma": "S/m",
      "alpha": "V/K",
      "beta": "1/K",
      "alphaSlope": "V/K^2",
      "hall": "m^3/C",
      "nernst": "V/(K T)",
      "righiLeduc": "1/T",
      "magnetoresistance": "1/T^2"
    },
    "category": "Metals",
    "material": {
      "name": "Aluminum",
      "rho": 2700,
      "Cp": 897,
      "k": 237,
      "sigma": 36658581.64703324,
      "alpha": -1.7e-06,
      "beta": 0.004167530854542974,
      "alphaSlope": 0,
      "color": "#96b8d5",
      "hall": -3.43e-11,
      "nernst": 0,
      "righiLeduc": -0.001257,
      "magnetoresistance": 1.58e-06
    },
    "notes": "Approximate bulk room-temperature preset. Supplier resistivity at 293.15 K (2.65e-8 Ohm m) and the tabulated temperature coefficient (0.00429 1/K) are treated as a local linear law referred to 20 C and rebased to 300 K: rho300 = 2.728e-8 Ohm m (CRC: 2.733e-8) and beta = 0.00417 1/K. Density, Cp and k are held constant. alphaSlope=0 is an assumption. Not a wide-temperature or alloy fit. Magnetic (3D): hall = -3.43e-11 m^3/C, the room-temperature low-field value (Hurd, via Yates et al.); aluminium is a two-band metal whose Hall coefficient changes sign at high fields, which this constant does not describe. righiLeduc = sigma*hall = -0.00126 1/T (Wiedemann-Franz law for the Hall components; electrons carry most of the heat). magnetoresistance = (sigma*hall)^2 = 1.6e-06 1/T^2, a Kohler-scale order-of-magnitude upper bound (zero for free electrons; the real value depends on the Fermi surface). nernst = 0: Mott-type estimates give |N| of order 1e-9 V/(K T) with a sign that is not established, negligible here.",
    "sources": [
      {
        "url": "https://www.goodfellow.com/global/material/metals/aluminium",
        "properties": "rho, Cp, k, resistivity"
      },
      {
        "url": "http://hyperphysics.phy-astr.gsu.edu/hbase/Tables/rstiv.html",
        "properties": "Temperature coefficient of resistivity 0.00429 1/K at 20 C (with resistivity 2.65e-8 Ohm m), used for beta and the 300 K rebasing."
      },
      {
        "url": "https://patents.google.com/patent/US8696989B2/en",
        "properties": "Table 1: representative Seebeck coefficient."
      },
      {
        "url": "https://arxiv.org/pdf/cond-mat/0702554",
        "properties": "Table I: experimental low-field Hall coefficients at room temperature, Cu -5.17e-11 and Al -3.43e-11 m^3/C (compiled from C. M. Hurd, The Hall Effect in Metals and Alloys, 1972)."
      },
      {
        "url": "https://doi.org/10.1103/PhysRevLett.84.2219",
        "properties": "Zhang et al. (2000): the Wiedemann-Franz law holds for the Hall components in copper, the basis of the Righi-Leduc estimate S = sigma*R_H."
      }
    ]
  },
  "Aluminum_nitride.json": {
    "format": "TE_2D_material",
    "version": 1,
    "referenceTemperature": 300,
    "units": {
      "rho": "kg/m^3",
      "Cp": "J/(kg K)",
      "k": "W/(m K)",
      "sigma": "S/m",
      "alpha": "V/K",
      "beta": "1/K",
      "alphaSlope": "V/K^2",
      "hall": "m^3/C",
      "nernst": "V/(K T)",
      "righiLeduc": "1/T",
      "magnetoresistance": "1/T^2"
    },
    "category": "Insulators",
    "material": {
      "name": "Aluminum nitride (AlN)",
      "rho": 3300,
      "Cp": 720,
      "k": 180,
      "sigma": 1e-12,
      "alpha": 0,
      "beta": 0,
      "alphaSlope": 0,
      "color": "#b7c9c2",
      "hall": 0,
      "nernst": 0,
      "righiLeduc": 0,
      "magnetoresistance": 0
    },
    "notes": "Sintered AlN substrate, the high-conductivity alternative to alumina plates. Data sheet values at 25 \u00b0C. The volume resistivity is above 1e14 ohm cm, so sigma = 1e-12 S/m is an upper bound. Density, Cp and k are held constant. alpha, beta and alphaSlope = 0 are modeling assumptions. Magnetic (3D): hall, nernst, righiLeduc and magnetoresistance = 0: an insulator carries no current, so these coefficients have no effect.",
    "sources": [
      {
        "url": "https://www.maruwa-g.com/e/products/ceramic/000314.html",
        "properties": "Grade AN-170: density, k, specific heat and volume resistivity."
      }
    ]
  },
  "Bi2Te3.json": {
    "format": "TE_2D_material",
    "version": 1,
    "referenceTemperature": 300,
    "units": {
      "rho": "kg/m^3",
      "Cp": "J/(kg K)",
      "k": "W/(m K)",
      "sigma": "S/m",
      "alpha": "V/K",
      "beta": "1/K",
      "alphaSlope": "V/K^2",
      "hall": "m^3/C",
      "nernst": "V/(K T)",
      "righiLeduc": "1/T",
      "magnetoresistance": "1/T^2"
    },
    "category": "Thermoelectrics and semimetals",
    "material": {
      "name": "Bi2Te3 (p-type)",
      "rho": 7740,
      "Cp": 154.4,
      "k": 1.6,
      "sigma": 110000.0,
      "alpha": 0.0002,
      "beta": 0,
      "alphaSlope": 0,
      "color": "#73d8d0",
      "hall": 3.121e-07,
      "nernst": 1.59e-06,
      "righiLeduc": 0.013,
      "magnetoresistance": 0.000307
    },
    "notes": "Constant-property COMSOL thermoelectric-leg benchmark, used at nominal 300 K. Positive Seebeck denotes this p-type model. beta=0 and alphaSlope=0 are constant-property assumptions. Real Bi2Te3 depends on doping and orientation; not a universal bulk standard. Magnetic (3D): hall = +1/(n e) (Hall factor 1). nernst, magnetoresistance and righiLeduc are estimates from the single-parabolic-band Boltzmann model with Fermi-Dirac statistics and acoustic-phonon scattering (tau proportional to E^-1/2), at reduced Fermi level 0.07 fitted to this file's Seebeck coefficient: Hall factor 1.13, Hall mobility 389 cm^2/Vs; nernst = (kB/e)*mu_H*[<tau x>/<tau> - <tau^2 x>/<tau^2>] = 1.59e-06 V/(K T); magnetoresistance = 0.000307 1/T^2; righiLeduc = (kappa_e/kappa)*mu_H = 0.013 1/T with kappa_e = L*sigma*T, L = 1.62e-08 W Ohm/K^2. Signs follow E_y = N*B*dT/dx, the historical 'Gerlach' convention, in which bismuth is negative; the 'vortex' convention used for superconductors has the opposite sign. These are order-of-magnitude estimates: multiple anisotropic valleys and mixed scattering change them. Replace them with measured values when available.",
    "sources": [
      {
        "url": "https://doc.comsol.com/6.3/doc/com.comsol.help.models.heat.thermoelectric_leg/thermoelectric_leg.html",
        "properties": "All five scalar properties from Table 1; zero slopes are modeling assumptions."
      }
    ]
  },
  "Bi2Te3_n_type.json": {
    "format": "TE_2D_material",
    "version": 1,
    "referenceTemperature": 300,
    "units": {
      "rho": "kg/m^3",
      "Cp": "J/(kg K)",
      "k": "W/(m K)",
      "sigma": "S/m",
      "alpha": "V/K",
      "beta": "1/K",
      "alphaSlope": "V/K^2",
      "hall": "m^3/C",
      "nernst": "V/(K T)",
      "righiLeduc": "1/T",
      "magnetoresistance": "1/T^2"
    },
    "category": "Thermoelectrics and semimetals",
    "material": {
      "name": "Bi2Te3 n-type",
      "rho": 7740,
      "Cp": 154.4,
      "k": 1.6,
      "sigma": 110000.0,
      "alpha": -0.0002,
      "beta": 0,
      "alphaSlope": 0,
      "color": "#ae92d9",
      "hall": -3.121e-07,
      "nernst": 1.59e-06,
      "righiLeduc": -0.013,
      "magnetoresistance": 0.000307
    },
    "notes": "Illustrative n-type partner: same scalar properties as the p-type benchmark with ONLY the Seebeck sign reversed. This is a constructed demonstration preset, not measured n-type material data. Both slopes are zero. Magnetic (3D): hall = -1/(n e) (Hall factor 1). nernst, magnetoresistance and righiLeduc are estimates from the single-parabolic-band Boltzmann model with Fermi-Dirac statistics and acoustic-phonon scattering (tau proportional to E^-1/2), at reduced Fermi level 0.07 fitted to this file's Seebeck coefficient: Hall factor 1.13, Hall mobility 389 cm^2/Vs; nernst = (kB/e)*mu_H*[<tau x>/<tau> - <tau^2 x>/<tau^2>] = 1.59e-06 V/(K T); magnetoresistance = 0.000307 1/T^2; righiLeduc = (kappa_e/kappa)*mu_H = -0.013 1/T with kappa_e = L*sigma*T, L = 1.62e-08 W Ohm/K^2. Signs follow E_y = N*B*dT/dx, the historical 'Gerlach' convention, in which bismuth is negative; the 'vortex' convention used for superconductors has the opposite sign. These are order-of-magnitude estimates: multiple anisotropic valleys and mixed scattering change them. Replace them with measured values when available.",
    "sources": [
      {
        "url": "https://doc.comsol.com/6.3/doc/com.comsol.help.models.heat.thermoelectric_leg/thermoelectric_leg.html",
        "properties": "Positive-Seebeck benchmark is the starting point; the negative Seebeck sign is an explicit modeling assumption."
      }
    ]
  },
  "Bismuth.json": {
    "format": "TE_2D_material",
    "version": 1,
    "referenceTemperature": 300,
    "units": {
      "rho": "kg/m^3",
      "Cp": "J/(kg K)",
      "k": "W/(m K)",
      "sigma": "S/m",
      "alpha": "V/K",
      "beta": "1/K",
      "alphaSlope": "V/K^2",
      "hall": "m^3/C",
      "nernst": "V/(K T)",
      "righiLeduc": "1/T",
      "magnetoresistance": "1/T^2"
    },
    "category": "Thermoelectrics and semimetals",
    "material": {
      "name": "Bismuth (polycrystalline)",
      "rho": 9780,
      "Cp": 122,
      "k": 7.97,
      "sigma": 625000.0,
      "alpha": -7e-05,
      "beta": 0,
      "alphaSlope": 0,
      "hall": -4.91e-07,
      "nernst": -6.4e-06,
      "righiLeduc": -0.307,
      "magnetoresistance": 0.094,
      "color": "#b07fd0"
    },
    "notes": "Polycrystalline bismuth near room temperature, a semimetal with electrons and holes and the largest Hall, Nernst and Righi-Leduc responses in this library. sigma, hall and nernst come from one polycrystalline sample (Porter et al. 2024): resistivity 0.16 mOhm cm and Hall carrier density 1.27e19 cm^-3 (n-type) at 50 C, Hall mobility 0.31 m^2/Vs, and a low-field Nernst coefficient of -6.4 uV/(K T) at 20 C fitted for |B| < 0.2 T. That paper uses the historical (Gerlach) sign convention, in which bismuth is negative; it is this program's E_y = N*B*dT/dx (Behnia 2009). The vortex convention, common for superconductors, has the opposite sign. The handbook resistivity at 20 C is 1.29 uOhm m. alpha = -70 uV/K is typical of polycrystalline bismuth at 300 K (single crystals: about -50 uV/K perpendicular and -100 uV/K parallel to the trigonal axis). rho, Cp and k are handbook values. righiLeduc = sigma*hall, as measured for bismuth: its thermal Hall coefficient equals the Hall mobility (Kobayashi et al. 2012). magnetoresistance = mu_H^2 is an order-of-magnitude estimate for a compensated semimetal; measured values are large and depend on orientation and grain size. beta = 0 and alphaSlope = 0 (constant values). Validity: weak fields only, |B| up to about 0.2 T at 300 K. At higher fields the Nernst and Hall responses of bismuth become nonlinear, and the field also lowers the thermal conductivity (by about 16 % for heat perpendicular to the trigonal axis in a single crystal), which this constant-coefficient model does not include. Single crystals are strongly anisotropic, and the sign of their Nernst coefficient depends on the orientation of the field.",
    "sources": [
      {
        "url": "https://doi.org/10.1063/5.0222406",
        "properties": "Porter, Crawford and Toberer, Rev. Sci. Instrum. 95, 083903 (2024): polycrystalline Bi resistivity, Hall carrier density and mobility (50 C), low-field Nernst coefficient (20 C, historical Gerlach convention: bismuth is negative)."
      },
      {
        "url": "https://arxiv.org/pdf/0810.3887",
        "properties": "Behnia (2009): the two sign conventions of the Nernst coefficient. In the historical one, E_y = N*B*dT/dx, bismuth is negative."
      },
      {
        "url": "https://arxiv.org/pdf/1203.2237",
        "properties": "Kobayashi, Koizumi and Moritomo (2012): thermal Hall (Righi-Leduc) coefficient of bismuth, negative and equal to the Hall mobility sigma*R_H; thermal conductivity near 10-11 W/(m K) in a single crystal."
      },
      {
        "url": "https://arxiv.org/html/2501.17609",
        "properties": "Sola et al. (2025): orientation dependence and sign changes of the Nernst coefficient of Bi single crystals near room temperature; field-induced decrease of the thermal conductivity; resistivities 1.14 and 1.44 uOhm m perpendicular and parallel to the trigonal axis."
      },
      {
        "url": "https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/12441624",
        "properties": "Seebeck coefficient of bismuth at 300 K: about -70 uV/K polycrystalline, -50 and -100 uV/K perpendicular and parallel to the trigonal axis."
      },
      {
        "url": "https://en.wikipedia.org/wiki/Bismuth",
        "properties": "Handbook values: density 9.78 g/cm^3, molar heat capacity 25.52 J/(mol K) (122 J/(kg K)), thermal conductivity 7.97 W/(m K), resistivity 1.29 uOhm m at 20 C."
      }
    ]
  },
  "Borosilicate_glass.json": {
    "format": "TE_2D_material",
    "version": 1,
    "referenceTemperature": 300,
    "units": {
      "rho": "kg/m^3",
      "Cp": "J/(kg K)",
      "k": "W/(m K)",
      "sigma": "S/m",
      "alpha": "V/K",
      "beta": "1/K",
      "alphaSlope": "V/K^2",
      "hall": "m^3/C",
      "nernst": "V/(K T)",
      "righiLeduc": "1/T",
      "magnetoresistance": "1/T^2"
    },
    "category": "Insulators",
    "material": {
      "name": "Borosilicate glass",
      "rho": 2230,
      "Cp": 830,
      "k": 1.2,
      "sigma": 1e-12,
      "alpha": 0,
      "beta": 0,
      "alphaSlope": 0,
      "color": "#9fcfc4",
      "hall": 0,
      "nernst": 0,
      "righiLeduc": 0,
      "magnetoresistance": 0
    },
    "notes": "Float borosilicate glass of the 3.3 type. k is given at 90 \u00b0C and Cp as the mean over 20-100 \u00b0C. The resistivity of glass at room temperature is of order 1e11-1e15 ohm m; sigma = 1e-12 S/m is a representative value and behaves as an ideal electrical insulator in this app. Density, Cp and k are held constant. alpha, beta and alphaSlope = 0 are modeling assumptions. Magnetic (3D): hall, nernst, righiLeduc and magnetoresistance = 0: an insulator carries no current, so these coefficients have no effect.",
    "sources": [
      {
        "url": "https://www.schott.com/en-us/products/borofloat/technical-details",
        "properties": "BOROFLOAT 33: density, k and specific heat."
      },
      {
        "url": "https://en.wikipedia.org/wiki/Electrical_resistivity_and_conductivity",
        "properties": "Resistivity of glass."
      }
    ]
  },
  "Brass_70_30.json": {
    "format": "TE_2D_material",
    "version": 1,
    "referenceTemperature": 300,
    "units": {
      "rho": "kg/m^3",
      "Cp": "J/(kg K)",
      "k": "W/(m K)",
      "sigma": "S/m",
      "alpha": "V/K",
      "beta": "1/K",
      "alphaSlope": "V/K^2",
      "hall": "m^3/C",
      "nernst": "V/(K T)",
      "righiLeduc": "1/T",
      "magnetoresistance": "1/T^2"
    },
    "category": "Alloys",
    "material": {
      "name": "Brass (70Cu-30Zn)",
      "rho": 8530,
      "Cp": 377,
      "k": 121,
      "sigma": 16074800,
      "alpha": 7.2e-07,
      "beta": 0.001485,
      "alphaSlope": 0,
      "color": "#d9c36a",
      "hall": 0,
      "nernst": 0,
      "righiLeduc": 0,
      "magnetoresistance": 0
    },
    "notes": "Cartridge brass C26000, annealed. Conductivity 28 % IACS at 20 \u00b0C, rebased to 300 K with the manufacturer's mean coefficient 0.0015 1/K (0-300 \u00b0C). k = 70 Btu/(ft h \u00b0F). alpha = +6.0 uV/K against platinum (yellow brass, 0-100 \u00b0C) plus -5.28 uV/K for platinum: small and approximate. Density, Cp and k are held constant; alphaSlope = 0 is an assumption. Magnetic (3D): no checked Hall coefficient was found for this alloy, so hall, nernst, righiLeduc and magnetoresistance = 0 switch the effects off; they are not measured zeros. Enter measured values before using it in a magnetic field.",
    "sources": [
      {
        "url": "https://alloys.copper.org/alloy/C26000",
        "properties": "Density, Cp, k and electrical conductivity at 20 \u00b0C."
      },
      {
        "url": "https://www.wieland.com/hu/content/download/12542/file/M30_RP_EN.pdf",
        "properties": "CuZn30: temperature coefficient of resistance; Cp and conductivity as a cross-check."
      },
      {
        "url": "https://commons.princeton.edu/josephhenry/wp-content/uploads/sites/71/2019/08/Table-of-Seebeck-Coefficients-JH.pdf",
        "properties": "Yellow brass against platinum."
      },
      {
        "url": "https://patents.google.com/patent/US8696989B2/en",
        "properties": "Table 1: Seebeck coefficient of copper (+1.83 uV/K) or platinum (-5.28 uV/K), used to convert to absolute values."
      }
    ]
  },
  "Chromel.json": {
    "format": "TE_2D_material",
    "version": 1,
    "referenceTemperature": 300,
    "units": {
      "rho": "kg/m^3",
      "Cp": "J/(kg K)",
      "k": "W/(m K)",
      "sigma": "S/m",
      "alpha": "V/K",
      "beta": "1/K",
      "alphaSlope": "V/K^2",
      "hall": "m^3/C",
      "nernst": "V/(K T)",
      "righiLeduc": "1/T",
      "magnetoresistance": "1/T^2"
    },
    "category": "Alloys",
    "material": {
      "name": "Chromel (90Ni-10Cr)",
      "rho": 8720,
      "Cp": 448,
      "k": 19.2,
      "sigma": 1425640,
      "alpha": 2.08e-05,
      "beta": 0.0002994,
      "alphaSlope": 0,
      "color": "#a98a6b",
      "hall": 0,
      "nernst": 0,
      "righiLeduc": 0,
      "magnetoresistance": 0
    },
    "notes": "Positive leg of type K and type E thermocouples. Resistivity 70 uOhm cm at 20 \u00b0C with coefficient 0.0003 1/K (20-100 \u00b0C). alpha is the 280 K value: +26.13 uV/K against platinum plus -5.28 uV/K for platinum. With Alumel it gives 39.8 uV/K, the type K sensitivity at 280 K (about 40.5 uV/K at 300 K). Density, Cp and k are held constant; alphaSlope = 0 is an assumption. Magnetic (3D): no checked Hall coefficient was found for this alloy, so hall, nernst, righiLeduc and magnetoresistance = 0 switch the effects off; they are not measured zeros. Enter measured values before using it in a magnetic field.",
    "sources": [
      {
        "url": "https://www.aperam.com/sites/default/files/documents/Datasheet%20Thermocouple%20type%20K.pdf",
        "properties": "Density, k, resistivity and temperature coefficient of the type K legs."
      },
      {
        "url": "https://calfinewire.com/compare/alloys/thermocouple-wire",
        "properties": "Specific heat at 20 \u00b0C."
      },
      {
        "url": "https://nvlpubs.nist.gov/nistpubs/Legacy/MONO/nbsmonograph124.pdf",
        "properties": "NBS Monograph 124: Seebeck coefficients of the thermocouple types and of their legs against platinum, up to 280 K."
      },
      {
        "url": "https://patents.google.com/patent/US8696989B2/en",
        "properties": "Table 1: Seebeck coefficient of copper (+1.83 uV/K) or platinum (-5.28 uV/K), used to convert to absolute values."
      }
    ]
  },
  "Constantan.json": {
    "format": "TE_2D_material",
    "version": 1,
    "referenceTemperature": 300,
    "units": {
      "rho": "kg/m^3",
      "Cp": "J/(kg K)",
      "k": "W/(m K)",
      "sigma": "S/m",
      "alpha": "V/K",
      "beta": "1/K",
      "alphaSlope": "V/K^2",
      "hall": "m^3/C",
      "nernst": "V/(K T)",
      "righiLeduc": "1/T",
      "magnetoresistance": "1/T^2"
    },
    "category": "Alloys",
    "material": {
      "name": "Constantan (CuNi44)",
      "rho": 8900,
      "Cp": 410,
      "k": 23,
      "sigma": 2040700,
      "alpha": -3.85e-05,
      "beta": 8e-06,
      "alphaSlope": 0,
      "color": "#c08f7a",
      "hall": 0,
      "nernst": 0,
      "righiLeduc": 0,
      "magnetoresistance": 0
    },
    "notes": "Copper-nickel resistance and thermocouple alloy (type E and T negative leg; ISOTAN, CuNi44). Resistivity 49 uOhm cm at 20 \u00b0C; its temperature coefficient (8e-6 1/K) is practically zero. alpha at 280 K from NBS Monograph 124: type E 59.31 minus chromel against platinum 26.13, with platinum -5.28 uV/K. The data sheet value (-40 uV/K against copper) gives -38.2 uV/K. Density, Cp and k are held constant; alphaSlope = 0 is an assumption. Magnetic (3D): no checked Hall coefficient was found for this alloy, so hall, nernst, righiLeduc and magnetoresistance = 0 switch the effects off; they are not measured zeros. Enter measured values before using it in a magnetic field.",
    "sources": [
      {
        "url": "https://www.isabellenhuette.com/hubfs/Files/Data-sheets/LE/Resistor/ISOTAN.pdf",
        "properties": "Density, Cp, k, resistivity and emf against copper."
      },
      {
        "url": "https://en.wikipedia.org/wiki/Electrical_resistivity_and_conductivity",
        "properties": "Resistivity and temperature coefficient at 20 \u00b0C."
      },
      {
        "url": "https://nvlpubs.nist.gov/nistpubs/Legacy/MONO/nbsmonograph124.pdf",
        "properties": "NBS Monograph 124: Seebeck coefficients of the thermocouple types and of their legs against platinum, up to 280 K."
      },
      {
        "url": "https://patents.google.com/patent/US8696989B2/en",
        "properties": "Table 1: Seebeck coefficient of copper (+1.83 uV/K) or platinum (-5.28 uV/K), used to convert to absolute values."
      }
    ]
  },
  "Copper.json": {
    "format": "TE_2D_material",
    "version": 1,
    "referenceTemperature": 300,
    "units": {
      "rho": "kg/m^3",
      "Cp": "J/(kg K)",
      "k": "W/(m K)",
      "sigma": "S/m",
      "alpha": "V/K",
      "beta": "1/K",
      "alphaSlope": "V/K^2",
      "hall": "m^3/C",
      "nernst": "V/(K T)",
      "righiLeduc": "1/T",
      "magnetoresistance": "1/T^2"
    },
    "category": "Metals",
    "material": {
      "name": "Copper",
      "rho": 8960,
      "Cp": 385,
      "k": 401,
      "sigma": 57609096.762832925,
      "alpha": 1.83e-06,
      "beta": 0.003854929154470597,
      "alphaSlope": 0,
      "color": "#edaf6e",
      "hall": -5.17e-11,
      "nernst": 0,
      "righiLeduc": -0.002978,
      "magnetoresistance": 8.87e-06
    },
    "notes": "Approximate bulk room-temperature preset. Supplier resistivity at 20 C with the supplier's mean 0-100 C temperature coefficient (0.0043 1/K, referred to 0 C), taken as a linear law: beta = 0.0043/(1 + 0.0043*26.85) at 300 K, and rho(300 K) = rho(20 C)*(1 + 0.0043*26.85)/(1 + 0.0043*20). Density, Cp and k are held constant. Seebeck is a representative constant from the cited thermopile table; alphaSlope=0 is an assumption. Not a wide-temperature or thin-film fit. Magnetic (3D): hall = -5.17e-11 m^3/C, the room-temperature low-field value (Hurd, via Yates et al.). righiLeduc = sigma*hall = -0.00298 1/T (Wiedemann-Franz law for the Hall components; electrons carry most of the heat). magnetoresistance = (sigma*hall)^2 = 8.9e-06 1/T^2, a Kohler-scale order-of-magnitude upper bound (zero for free electrons; the real value depends on the Fermi surface). nernst = 0: Mott-type estimates give |N| of order 1e-9 V/(K T) with a sign that is not established, negligible here.",
    "sources": [
      {
        "url": "https://www.goodfellow.com/global/copper-disc-group",
        "properties": "rho, Cp, k, resistivity and temperature coefficient; reference temperatures as documented above."
      },
      {
        "url": "https://patents.google.com/patent/US8696989B2/en",
        "properties": "Table 1: representative Seebeck coefficient."
      },
      {
        "url": "https://arxiv.org/pdf/cond-mat/0702554",
        "properties": "Table I: experimental low-field Hall coefficients at room temperature, Cu -5.17e-11 and Al -3.43e-11 m^3/C (compiled from C. M. Hurd, The Hall Effect in Metals and Alloys, 1972)."
      },
      {
        "url": "https://doi.org/10.1103/PhysRevLett.84.2219",
        "properties": "Zhang et al. (2000): the Wiedemann-Franz law holds for the Hall components in copper, the basis of the Righi-Leduc estimate S = sigma*R_H."
      }
    ]
  },
  "FR4.json": {
    "format": "TE_2D_material",
    "version": 1,
    "referenceTemperature": 300,
    "units": {
      "rho": "kg/m^3",
      "Cp": "J/(kg K)",
      "k": "W/(m K)",
      "sigma": "S/m",
      "alpha": "V/K",
      "beta": "1/K",
      "alphaSlope": "V/K^2",
      "hall": "m^3/C",
      "nernst": "V/(K T)",
      "righiLeduc": "1/T",
      "magnetoresistance": "1/T^2"
    },
    "category": "Insulators",
    "material": {
      "name": "FR-4 (circuit board)",
      "rho": 1850,
      "Cp": 1000,
      "k": 0.3,
      "sigma": 1e-12,
      "alpha": 0,
      "beta": 0,
      "alphaSlope": 0,
      "color": "#5f9a5c",
      "hall": 0,
      "nernst": 0,
      "righiLeduc": 0,
      "magnetoresistance": 0
    },
    "notes": "Glass-epoxy laminate without copper. k is the through-plane value (0.29-0.34 W/(m K)); in the plane of the board it is about three times larger (0.8-1.1 W/(m K)), which this isotropic model does not describe. Cp is that of the similar laminate G-10 CR (NIST fit at 300 K). sigma = 1e-12 S/m is a representative value and behaves as an ideal electrical insulator in this app. Density, Cp and k are held constant. alpha, beta and alphaSlope = 0 are modeling assumptions. Magnetic (3D): hall, nernst, righiLeduc and magnetoresistance = 0: an insulator carries no current, so these coefficients have no effect.",
    "sources": [
      {
        "url": "https://en.wikipedia.org/wiki/FR-4",
        "properties": "Density and k in both directions."
      },
      {
        "url": "https://trc.nist.gov/cryogenics/materials/G-10%20CR%20Fiberglass%20Epoxy/G10CRFiberglassEpoxy_rev.htm",
        "properties": "G-10 CR: Cp fit, 4-300 K."
      }
    ]
  },
  "Fused_silica.json": {
    "format": "TE_2D_material",
    "version": 1,
    "referenceTemperature": 300,
    "units": {
      "rho": "kg/m^3",
      "Cp": "J/(kg K)",
      "k": "W/(m K)",
      "sigma": "S/m",
      "alpha": "V/K",
      "beta": "1/K",
      "alphaSlope": "V/K^2",
      "hall": "m^3/C",
      "nernst": "V/(K T)",
      "righiLeduc": "1/T",
      "magnetoresistance": "1/T^2"
    },
    "category": "Insulators",
    "material": {
      "name": "Fused silica (SiO2)",
      "rho": 2200,
      "Cp": 770,
      "k": 1.38,
      "sigma": 1e-14,
      "alpha": 0,
      "beta": 0,
      "alphaSlope": 0,
      "color": "#bcd6e6",
      "hall": 0,
      "nernst": 0,
      "righiLeduc": 0,
      "magnetoresistance": 0
    },
    "notes": "High-purity synthetic silica glass at 25 \u00b0C. Its resistivity exceeds 1e17 ohm m: sigma = 1e-14 S/m is an upper bound; any value this small behaves as an ideal electrical insulator in this app. Density, Cp and k are held constant. alpha, beta and alphaSlope = 0 are modeling assumptions. Magnetic (3D): hall, nernst, righiLeduc and magnetoresistance = 0: an insulator carries no current, so these coefficients have no effect.",
    "sources": [
      {
        "url": "https://www.corning.com/media/worldwide/csm/documents/HPFS_Product_Brochure_All_Grades_2025_11.pdf",
        "properties": "HPFS 7980: density, k and specific heat."
      },
      {
        "url": "https://en.wikipedia.org/wiki/Electrical_resistivity_and_conductivity",
        "properties": "Resistivity of fused quartz."
      }
    ]
  },
  "Ge_n_1e15.json": {
    "format": "TE_2D_material",
    "version": 1,
    "referenceTemperature": 300,
    "units": {
      "rho": "kg/m^3",
      "Cp": "J/(kg K)",
      "k": "W/(m K)",
      "sigma": "S/m",
      "alpha": "V/K",
      "beta": "1/K",
      "alphaSlope": "V/K^2",
      "hall": "m^3/C",
      "nernst": "V/(K T)",
      "righiLeduc": "1/T",
      "magnetoresistance": "1/T^2"
    },
    "category": "Semiconductors",
    "material": {
      "name": "Ge n-type, 1e15 cm-3",
      "rho": 5323,
      "Cp": 310,
      "k": 58,
      "sigma": 62.175,
      "alpha": -0.00102,
      "beta": 0.00553,
      "alphaSlope": 2e-07,
      "hall": -0.006242,
      "nernst": 1.97e-05,
      "righiLeduc": -2.18e-06,
      "magnetoresistance": 0.0571,
      "color": "#9fc18e"
    },
    "notes": "Model preset: n-type Ge with 1e+15 donors/cm^3, fully ionized, at 300 K. rho, Cp and k are the Ioffe room-temperature values (k is for pure Ge; heavy doping lowers k by tens of percent, not included). Mobility 3881 cm^2/Vs from the Ioffe/Hilsum electron Hall mobility formula; sigma = n e mu. alpha and alphaSlope are measured and include phonon drag: crystals of Geballe and Hull (1954) with 7.8e14 and 6.4e15 donors/cm^3, interpolated in the logarithm of the doping or of the resistivity, give -1.03 to -1.04 mV/K, and those of Frederikse (1953) with 1.7 ohm cm and of Amith (1965) with 1.3e15 donors/cm^3, brought to this preset with kB/e = 86 uV/K per e-fold, -0.99 to -1.00 mV/K. The magnitude falls slowly as the temperature rises, because phonon drag falls faster than the diffusion part grows: the measured slopes are 0 to 0.5 uV/K^2 between 200 and 300 K. beta = 0.00553 1/K linearizes the lattice mobility law T^-1.66 at 300 K. The linear laws do not contain intrinsic conduction (ni = 2.3e13 cm^-3 at 300 K). Calculated with the intrinsic density of Morin and Maita (1954) and the lattice mobilities, it lowers the magnitude of alpha by about 1 % at 330 K and 5 to 6 % at 350 K, and raises sigma by about 9 % at 350 K. The Hall coefficient, constant here, falls by about 11 % at 350 K. Use this preset below about 340 K. Magnetic (3D): hall = -1/(n e) (Hall factor 1). nernst, magnetoresistance and righiLeduc are estimates from the single-parabolic-band Boltzmann model with Fermi-Dirac statistics and acoustic-phonon scattering (tau proportional to E^-1/2) at the reduced Fermi level of this doping, -9.21: Hall factor 1.18, Hall mobility 4572 cm^2/Vs; nernst = (kB/e)*mu_H*[<tau x>/<tau> - <tau^2 x>/<tau^2>] = 1.97e-05 V/(K T); magnetoresistance = 0.0571 1/T^2; righiLeduc = (kappa_e/kappa)*mu_H = -2.18e-06 1/T with kappa_e = L*sigma*T, L = 1.49e-08 W Ohm/K^2. Signs follow E_y = N*B*dT/dx, the historical 'Gerlach' convention, in which bismuth is negative; the 'vortex' convention used for superconductors has the opposite sign. These are order-of-magnitude estimates: multiple anisotropic valleys and mixed scattering change them. Replace them with measured values when available.",
    "sources": [
      {
        "url": "https://www.ioffe.ru/SVA/NSM/Semicond/Ge/",
        "properties": "Ioffe NSM archive, Ge basic and thermal parameters at 300 K: density 5.3234 g/cm^3, specific heat 0.31 J/(g K), thermal conductivity 0.58 W/(cm K), Nc = 1.0e19 and Nv = 5.0e18 cm^-3."
      },
      {
        "url": "https://www.ioffe.ru/SVA/NSM/Semicond/Ge/electric.html",
        "properties": "Electron Hall mobility 3900/(1 + N*1e-17)^(1/2) cm^2/Vs (Hilsum 1974); lattice mobilities 4.9e7*T^-1.66 (electrons) and 1.05e9*T^-2.33 (holes) cm^2/Vs; limits 3900 and 1900 cm^2/Vs."
      },
      {
        "url": "https://doi.org/10.1103/PhysRev.139.A1624",
        "properties": "Amith, Phys. Rev. 139, A1624 (1965): crystal with 1.3e15 donors/cm^3 at 295 K, read from the plot in arXiv:1911.12149, Fig. 4c."
      },
      {
        "url": "https://doi.org/10.1103/PhysRev.94.1134",
        "properties": "Geballe and Hull, Phys. Rev. 94, 1134 (1954), Table I and Fig. 3: crystals with 7.8e14 and 6.4e15 donors/cm^3 from 125 to 308 K."
      },
      {
        "url": "https://doi.org/10.1103/PhysRev.92.248",
        "properties": "Frederikse, Phys. Rev. 92, 248 (1953), Fig. 2: n-type crystal with 1.7 ohm cm from 173 to 299 K."
      },
      {
        "url": "https://doi.org/10.1103/PhysRev.94.1525",
        "properties": "Morin and Maita, Phys. Rev. 94, 1525 (1954): intrinsic carrier density, np = 3.10e32*T^3*exp(-0.785 eV/kT) cm^-6."
      }
    ]
  },
  "Ge_n_1e19.json": {
    "format": "TE_2D_material",
    "version": 1,
    "referenceTemperature": 300,
    "units": {
      "rho": "kg/m^3",
      "Cp": "J/(kg K)",
      "k": "W/(m K)",
      "sigma": "S/m",
      "alpha": "V/K",
      "beta": "1/K",
      "alphaSlope": "V/K^2",
      "hall": "m^3/C",
      "nernst": "V/(K T)",
      "righiLeduc": "1/T",
      "magnetoresistance": "1/T^2"
    },
    "category": "Semiconductors",
    "material": {
      "name": "Ge n-type, 1e19 cm-3",
      "rho": 5323,
      "Cp": 310,
      "k": 58,
      "sigma": 62175.0,
      "alpha": -0.000315,
      "beta": 0,
      "alphaSlope": -2.5e-07,
      "hall": -6.242e-07,
      "nernst": 1.76e-06,
      "righiLeduc": -0.000231,
      "magnetoresistance": 0.000363,
      "color": "#6f9e5f"
    },
    "notes": "Model preset: n-type Ge with 1e+19 donors/cm^3, fully ionized, at 300 K. rho, Cp and k are the Ioffe room-temperature values (k is for pure Ge; heavy doping lowers k by tens of percent, not included). Mobility 388.1 cm^2/Vs from the Ioffe/Hilsum electron Hall mobility formula; sigma = n e mu. alpha is measured and includes phonon drag: crystals with 2.3e18 donors/cm^3, -0.46 mV/K (Geballe and Hull 1954), and with 1.1e19 donors/cm^3, -0.31 mV/K (Amith 1965), interpolated in the logarithm of the doping, give -0.32 mV/K. No measurement of a crystal with this doping at several temperatures was found: alphaSlope is interpolated in the logarithm of the doping between the first crystal, whose alpha does not change from 200 to 300 K, and the nearest epitaxial film, Ge-Si-Sn with 2e19 electrons/cm^3 and -0.36 uV/K^2 (Kurosawa 2024). Films of Ge-Sn and Ge with 3.5e19 and 5e19 electrons/cm^3, -0.24 to -0.37 uV/K^2 (Kurosawa et al. 2026), lead to about -0.15 uV/K^2: the slope is uncertain by about 0.2 uV/K^2. Polycrystalline films have a smaller alpha, about -0.23 mV/K at this doping (Ozawa et al. 2021). beta = 0: the impurity-limited mobility changes little near 300 K. Magnetic (3D): hall = -1/(n e) (Hall factor 1). nernst, magnetoresistance and righiLeduc are estimates from the single-parabolic-band Boltzmann model with Fermi-Dirac statistics and acoustic-phonon scattering (tau proportional to E^-1/2) at the reduced Fermi level of this doping, 0.35: Hall factor 1.13, Hall mobility 437 cm^2/Vs; nernst = (kB/e)*mu_H*[<tau x>/<tau> - <tau^2 x>/<tau^2>] = 1.76e-06 V/(K T); magnetoresistance = 0.000363 1/T^2; righiLeduc = (kappa_e/kappa)*mu_H = -0.000231 1/T with kappa_e = L*sigma*T, L = 1.65e-08 W Ohm/K^2. Signs follow E_y = N*B*dT/dx, the historical 'Gerlach' convention, in which bismuth is negative; the 'vortex' convention used for superconductors has the opposite sign. These are order-of-magnitude estimates: multiple anisotropic valleys and mixed scattering change them; at this doping ionized-impurity scattering limits the mobility and would make the Nernst coefficient smaller or negative, so its value mainly indicates the magnitude. Replace them with measured values when available.",
    "sources": [
      {
        "url": "https://www.ioffe.ru/SVA/NSM/Semicond/Ge/",
        "properties": "Ioffe NSM archive, Ge basic and thermal parameters at 300 K: density 5.3234 g/cm^3, specific heat 0.31 J/(g K), thermal conductivity 0.58 W/(cm K), Nc = 1.0e19 and Nv = 5.0e18 cm^-3."
      },
      {
        "url": "https://www.ioffe.ru/SVA/NSM/Semicond/Ge/electric.html",
        "properties": "Electron Hall mobility 3900/(1 + N*1e-17)^(1/2) cm^2/Vs (Hilsum 1974); lattice mobilities 4.9e7*T^-1.66 (electrons) and 1.05e9*T^-2.33 (holes) cm^2/Vs; limits 3900 and 1900 cm^2/Vs."
      },
      {
        "url": "https://doi.org/10.1103/PhysRev.139.A1624",
        "properties": "Amith, Phys. Rev. 139, A1624 (1965): crystal with 1.1e19 donors/cm^3 at 295 K, read from the plot in arXiv:1911.12149, Fig. 4c."
      },
      {
        "url": "https://doi.org/10.1103/PhysRev.94.1134",
        "properties": "Geballe and Hull, Phys. Rev. 94, 1134 (1954), Table I and Fig. 3: crystal with 2.3e18 donors/cm^3 from 152 to 304 K."
      },
      {
        "url": "https://kaken.nii.ac.jp/file/KAKENHI-PROJECT-21H01366/21H01366seika.pdf",
        "properties": "Kurosawa, final report of the project KAKENHI 21H01366 (2024), Fig. 2: epitaxial Ge-Si-Sn film with 2e19 electrons/cm^3 from 140 to 300 K."
      },
      {
        "url": "https://doi.org/10.60893/figshare.apl.33048140.v1",
        "properties": "Kurosawa et al., Appl. Phys. Lett. 129, 062102 (2026), doi.org/10.1063/5.0346412, supplement, Fig. 1: epitaxial films of Ge with 5e19 and of Ge-Sn with 3.5e19 electrons/cm^3 from 150 to 300 K."
      },
      {
        "url": "https://doi.org/10.11470/jsapmeeting.2021.2.0_1793",
        "properties": "Ozawa, Imajo, Suemasu and Toko, 82nd JSAP Autumn Meeting (2021), abstract 10p-N406-1, Fig. 4: polycrystalline phosphorus-doped films at room temperature."
      }
    ]
  },
  "Ge_p_1e15.json": {
    "format": "TE_2D_material",
    "version": 1,
    "referenceTemperature": 300,
    "units": {
      "rho": "kg/m^3",
      "Cp": "J/(kg K)",
      "k": "W/(m K)",
      "sigma": "S/m",
      "alpha": "V/K",
      "beta": "1/K",
      "alphaSlope": "V/K^2",
      "hall": "m^3/C",
      "nernst": "V/(K T)",
      "righiLeduc": "1/T",
      "magnetoresistance": "1/T^2"
    },
    "category": "Semiconductors",
    "material": {
      "name": "Ge p-type, 1e15 cm-3",
      "rho": 5323,
      "Cp": 310,
      "k": 58,
      "sigma": 28.458,
      "alpha": 0.00095,
      "beta": 0.00777,
      "alphaSlope": 0,
      "hall": 0.006242,
      "nernst": 9.01e-06,
      "righiLeduc": 4.57e-07,
      "magnetoresistance": 0.012,
      "color": "#c18ea9"
    },
    "notes": "Model preset: p-type Ge with 1e+15 acceptors/cm^3, fully ionized, at 300 K. rho, Cp and k are the Ioffe room-temperature values (k is for pure Ge; heavy doping lowers k by tens of percent, not included). Mobility 1776 cm^2/Vs from the Ioffe lattice formula 1.05e9*T^-2.33 at 300 K; sigma = n e mu. alpha and alphaSlope are measured and include phonon drag: crystals of Geballe and Hull (1954) with 1.6e14, 1.9e14 and 1.5e15 acceptors/cm^3, the first two corrected for intrinsic conduction, give 0.94 to 0.97 mV/K when interpolated in the logarithm of the doping or of the resistivity; each alone, brought to this preset with kB/e = 86 uV/K per e-fold, gives 0.87 to 0.98 mV/K. alphaSlope is 0 because alpha of the third crystal is the same within 1 % from 216 to 307 K. beta = 0.00777 1/K linearizes the lattice mobility law T^-2.33 at 300 K. The linear laws do not contain intrinsic conduction (ni = 2.3e13 cm^-3 at 300 K). Calculated with the intrinsic density of Morin and Maita (1954) and the lattice mobilities, it lowers alpha by about 2 % at 320 K, 6 % at 330 K and 30 % at 350 K, with a change of sign near 380 K, and raises sigma by about 20 % at 350 K, because the electrons are more mobile than the holes. The Hall coefficient, constant here, falls to about half at 350 K. Use this preset below about 320 K. Magnetic (3D): hall = +1/(n e) (Hall factor 1; Morin (1954) measured 1.7 to 1.8 on high-purity p-type Ge between 275 and 290 K, and the measured Hall mobility at this doping, 2260 cm^2/Vs, divided by the mobility used here gives 1.3). nernst, magnetoresistance and righiLeduc are estimates from the single-parabolic-band Boltzmann model with Fermi-Dirac statistics and acoustic-phonon scattering (tau proportional to E^-1/2) at the reduced Fermi level of this doping, -8.52: Hall factor 1.18, Hall mobility 2093 cm^2/Vs; nernst = (kB/e)*mu_H*[<tau x>/<tau> - <tau^2 x>/<tau^2>] = 9.01e-06 V/(K T); magnetoresistance = 0.012 1/T^2; righiLeduc = (kappa_e/kappa)*mu_H = 4.57e-07 1/T with kappa_e = L*sigma*T, L = 1.49e-08 W Ohm/K^2. Signs follow E_y = N*B*dT/dx, the historical 'Gerlach' convention, in which bismuth is negative; the 'vortex' convention used for superconductors has the opposite sign. These are order-of-magnitude estimates: multiple anisotropic valleys and mixed scattering change them. Replace them with measured values when available.",
    "sources": [
      {
        "url": "https://www.ioffe.ru/SVA/NSM/Semicond/Ge/",
        "properties": "Ioffe NSM archive, Ge basic and thermal parameters at 300 K: density 5.3234 g/cm^3, specific heat 0.31 J/(g K), thermal conductivity 0.58 W/(cm K), Nc = 1.0e19 and Nv = 5.0e18 cm^-3."
      },
      {
        "url": "https://www.ioffe.ru/SVA/NSM/Semicond/Ge/electric.html",
        "properties": "Electron Hall mobility 3900/(1 + N*1e-17)^(1/2) cm^2/Vs (Hilsum 1974); lattice mobilities 4.9e7*T^-1.66 (electrons) and 1.05e9*T^-2.33 (holes) cm^2/Vs; limits 3900 and 1900 cm^2/Vs; curves of the hole Hall mobility against doping and of the hole Hall factor against temperature (Morin 1954)."
      },
      {
        "url": "https://doi.org/10.1103/PhysRev.94.1134",
        "properties": "Geballe and Hull, Phys. Rev. 94, 1134 (1954), Table I and Fig. 2: crystals with 1.6e14, 1.9e14 and 1.5e15 acceptors/cm^3 from 152 to 307 K. The value at 300 K of the crystal with 1.5e15 is also in Fig. 4.4 of doi.org/10.14945/00024293, marked as a reported value."
      },
      {
        "url": "https://doi.org/10.1103/PhysRev.94.1525",
        "properties": "Morin and Maita, Phys. Rev. 94, 1525 (1954): intrinsic carrier density, np = 3.10e32*T^3*exp(-0.785 eV/kT) cm^-6."
      }
    ]
  },
  "Ge_p_1e19.json": {
    "format": "TE_2D_material",
    "version": 1,
    "referenceTemperature": 300,
    "units": {
      "rho": "kg/m^3",
      "Cp": "J/(kg K)",
      "k": "W/(m K)",
      "sigma": "S/m",
      "alpha": "V/K",
      "beta": "1/K",
      "alphaSlope": "V/K^2",
      "hall": "m^3/C",
      "nernst": "V/(K T)",
      "righiLeduc": "1/T",
      "magnetoresistance": "1/T^2"
    },
    "category": "Semiconductors",
    "material": {
      "name": "Ge p-type, 1e19 cm-3",
      "rho": 5323,
      "Cp": 310,
      "k": 58,
      "sigma": 43259.0,
      "alpha": 0.00028,
      "beta": 0,
      "alphaSlope": 2e-07,
      "hall": 6.242e-07,
      "nernst": 1.11e-06,
      "righiLeduc": 0.000117,
      "magnetoresistance": 0.000122,
      "color": "#9e5f7f"
    },
    "notes": "Model preset: p-type Ge with 1e+19 acceptors/cm^3, fully ionized, at 300 K. rho, Cp and k are the Ioffe room-temperature values (k is for pure Ge; the crystal of Ohishi et al. (2016) with this doping has 54 W/(m K) at 296 K, 7 % less). Mobility 270 cm^2/Vs from measured curves: the Ioffe resistivity curve of p-type Ge gives 265 and its hole Hall mobility curve 271 at this doping; sigma = n e mu. alpha and alphaSlope are measured and include phonon drag: the gallium-doped crystal of Ohishi et al. (2016) with 1.0e19 holes/cm^3 has 0.28 mV/K, and that of Geballe and Hull (1954) with 7.1e18 acceptors/cm^3, 0.30 mV/K, leads to 0.26 to 0.27 mV/K. Their slopes lie between 0.1 and 0.3 uV/K^2 from 180 to 430 K. Polycrystalline films have a smaller alpha, about 0.19 mV/K at this doping (Ozawa et al. 2021). beta = 0 is a simplification: the resistivity of the crystal of Ohishi et al. rises by about 0.2 % per kelvin above 310 K. Magnetic (3D): hall = +1/(n e) (Hall factor 1). nernst, magnetoresistance and righiLeduc are estimates from the single-parabolic-band Boltzmann model with Fermi-Dirac statistics and acoustic-phonon scattering (tau proportional to E^-1/2) at the reduced Fermi level of this doping, 1.38: Hall factor 1.09, Hall mobility 295 cm^2/Vs; nernst = (kB/e)*mu_H*[<tau x>/<tau> - <tau^2 x>/<tau^2>] = 1.11e-06 V/(K T); magnetoresistance = 0.000122 1/T^2; righiLeduc = (kappa_e/kappa)*mu_H = 0.000117 1/T with kappa_e = L*sigma*T, L = 1.77e-08 W Ohm/K^2. Signs follow E_y = N*B*dT/dx, the historical 'Gerlach' convention, in which bismuth is negative; the 'vortex' convention used for superconductors has the opposite sign. These are order-of-magnitude estimates: multiple anisotropic valleys and mixed scattering change them; at this doping ionized-impurity scattering limits the mobility and would make the Nernst coefficient smaller or negative, so its value mainly indicates the magnitude. Replace them with measured values when available.",
    "sources": [
      {
        "url": "https://www.ioffe.ru/SVA/NSM/Semicond/Ge/",
        "properties": "Ioffe NSM archive, Ge basic and thermal parameters at 300 K: density 5.3234 g/cm^3, specific heat 0.31 J/(g K), thermal conductivity 0.58 W/(cm K), Nc = 1.0e19 and Nv = 5.0e18 cm^-3."
      },
      {
        "url": "https://www.ioffe.ru/SVA/NSM/Semicond/Ge/electric.html",
        "properties": "Electron Hall mobility 3900/(1 + N*1e-17)^(1/2) cm^2/Vs (Hilsum 1974); lattice mobilities 4.9e7*T^-1.66 (electrons) and 1.05e9*T^-2.33 (holes) cm^2/Vs; limits 3900 and 1900 cm^2/Vs; curves of resistivity and of hole Hall mobility against doping."
      },
      {
        "url": "https://doi.org/10.7567/JJAP.55.051301",
        "properties": "Ohishi et al., Jpn. J. Appl. Phys. 55, 051301 (2016), Figs. 1 and 2: gallium-doped crystal with 1.0e19 holes/cm^3, alpha from 307 to 817 K, resistivity from 311 K and k from 296 K. Values from the Starrydata collection, doi.org/10.6084/m9.figshare.30747185."
      },
      {
        "url": "https://doi.org/10.1103/PhysRev.94.1134",
        "properties": "Geballe and Hull, Phys. Rev. 94, 1134 (1954), Table I and Fig. 2: gallium-doped crystal with 7.1e18 acceptors/cm^3 from 184 to 304 K. The value at 300 K is also in Fig. 4.4 of doi.org/10.14945/00024293, marked as a reported value."
      },
      {
        "url": "https://doi.org/10.11470/jsapmeeting.2021.2.0_1793",
        "properties": "Ozawa, Imajo, Suemasu and Toko, 82nd JSAP Autumn Meeting (2021), abstract 10p-N406-1, Fig. 4: polycrystalline gallium-doped films at room temperature."
      }
    ]
  },
  "Ge_p_reference.json": {
    "format": "TE_2D_material",
    "version": 1,
    "referenceTemperature": 300,
    "units": {
      "rho": "kg/m^3",
      "Cp": "J/(kg K)",
      "k": "W/(m K)",
      "sigma": "S/m",
      "alpha": "V/K",
      "beta": "1/K",
      "alphaSlope": "V/K^2",
      "hall": "m^3/C",
      "nernst": "V/(K T)",
      "righiLeduc": "1/T",
      "magnetoresistance": "1/T^2"
    },
    "category": "Semiconductors",
    "material": {
      "name": "Ge-p, reference",
      "rho": 5323,
      "Cp": 310,
      "k": 58,
      "sigma": 8340.3,
      "alpha": 0.00044,
      "beta": 0.00271,
      "alphaSlope": 1e-07,
      "hall": 7.43e-06,
      "nernst": 3.08e-06,
      "righiLeduc": 4.73e-05,
      "magnetoresistance": 0.00134,
      "color": "#b07a96"
    },
    "notes": "Reference model preset: p-type Ge with 8.4e+17 acceptors/cm^3, fully ionized, at 300 K. rho, Cp and k are the Ioffe room-temperature values (k is for pure Ge; doping lowers k, not included). Mobility 619.7 cm^2/Vs from the Hilsum-type scaling 1900/(1 + N*1e-17)^(1/2), an assumption: the source gives this form for electrons only; sigma = p e mu (resistivity 0.0120 Ohm cm; scale sigma if the sample's measured resistivity differs). alpha and alphaSlope are interpolated between measured gallium-doped crystals and include phonon drag: in the logarithm of the doping or of the resistivity, those of Geballe and Hull (1954) with 6.0e17 and 7.1e18 acceptors/cm^3 give 0.44 to 0.45 mV/K, and those of Ohishi et al. (2016) with 5.7e16 and 3.4e18 holes/cm^3 0.43 to 0.45 mV/K. The slopes of these crystals lie between -0.25 and 0.3 uV/K^2. Two newer wafers with lower doping have less than these crystals lead to: 0.46 instead of 0.49 mV/K at 4.7e17 holes/cm^3 (Manimuthu 2016) and 0.54 instead of 0.60 to 0.63 mV/K at 55.5 mohm cm (Guralnik et al. 2022). beta = 0.00271 1/K from Matthiessen's rule: the lattice-limited mobility (1776 cm^2/Vs, T^-2.33) carries 35 % of the resistivity, and the impurity-limited part is taken as constant near 300 K, as in the 1e19 preset. Intrinsic conduction, which the linear laws do not contain, lowers alpha noticeably above roughly 550 K. Magnetic (3D): hall = +1/(p e) (Hall factor 1). nernst, magnetoresistance and righiLeduc are estimates from the single-parabolic-band Boltzmann model with Fermi-Dirac statistics and acoustic-phonon scattering (tau proportional to E^-1/2) at the reduced Fermi level of this doping, -1.72: Hall factor 1.17, Hall mobility 723 cm^2/Vs; nernst = (kB/e)*mu_H*[<tau x>/<tau> - <tau^2 x>/<tau^2>] = 3.08e-06 V/(K T); magnetoresistance = 0.00134 1/T^2; righiLeduc = (kappa_e/kappa)*mu_H = 4.73e-05 1/T with kappa_e = L*sigma*T, L = 1.52e-08 W Ohm/K^2. Signs follow E_y = N*B*dT/dx, the historical 'Gerlach' convention, in which bismuth is negative; the 'vortex' convention used for superconductors has the opposite sign. These are order-of-magnitude estimates: multiple anisotropic valleys and mixed scattering change them; at this doping ionized-impurity scattering already limits the mobility and would make the Nernst coefficient smaller or negative, so its value mainly indicates the magnitude. Replace them with measured values when available.",
    "sources": [
      {
        "url": "https://www.ioffe.ru/SVA/NSM/Semicond/Ge/",
        "properties": "Ioffe NSM archive, Ge basic and thermal parameters at 300 K: density 5.3234 g/cm^3, specific heat 0.31 J/(g K), thermal conductivity 0.58 W/(cm K), Nc = 1.0e19 and Nv = 5.0e18 cm^-3."
      },
      {
        "url": "https://www.ioffe.ru/SVA/NSM/Semicond/Ge/electric.html",
        "properties": "Electron Hall mobility 3900/(1 + N*1e-17)^(1/2) cm^2/Vs (Hilsum 1974); lattice mobilities 4.9e7*T^-1.66 (electrons) and 1.05e9*T^-2.33 (holes) cm^2/Vs; limits 3900 and 1900 cm^2/Vs."
      },
      {
        "url": "https://doi.org/10.7567/JJAP.55.051301",
        "properties": "Ohishi et al., Jpn. J. Appl. Phys. 55, 051301 (2016), Fig. 1: gallium-doped crystals with 5.7e16 holes/cm^3 from 307 to 860 K and 3.4e18 holes/cm^3 from 310 to 868 K, used up to 425 K: above it intrinsic conduction lowers alpha of the first one. Values from the Starrydata collection, doi.org/10.6084/m9.figshare.30747185."
      },
      {
        "url": "https://doi.org/10.1088/1361-6501/ac88ea",
        "properties": "Guralnik et al., Meas. Sci. Technol. 33, 125001 (2022), Table 1: gallium-doped wafer, 0.540 mV/K at 55.5 mohm cm."
      },
      {
        "url": "https://doi.org/10.1103/PhysRev.94.1134",
        "properties": "Geballe and Hull, Phys. Rev. 94, 1134 (1954), Table I and Fig. 2: gallium-doped crystals with 6.0e17 and 7.1e18 acceptors/cm^3 from 149 to 307 K."
      },
      {
        "url": "https://doi.org/10.14945/00024293",
        "properties": "Veerappan Manimuthu, thesis, Shizuoka University (2016), Fig. 4.4: bulk p-type wafer with 4.7e17 holes/cm^3, 0.46 mV/K; its points marked 'Ge (reported)' have the doping and the values of the crystals of Geballe and Hull."
      }
    ]
  },
  "Gold.json": {
    "format": "TE_2D_material",
    "version": 1,
    "referenceTemperature": 300,
    "units": {
      "rho": "kg/m^3",
      "Cp": "J/(kg K)",
      "k": "W/(m K)",
      "sigma": "S/m",
      "alpha": "V/K",
      "beta": "1/K",
      "alphaSlope": "V/K^2",
      "hall": "m^3/C",
      "nernst": "V/(K T)",
      "righiLeduc": "1/T",
      "magnetoresistance": "1/T^2"
    },
    "category": "Metals",
    "material": {
      "name": "Gold",
      "rho": 19300,
      "Cp": 129,
      "k": 318,
      "sigma": 44329879.98095458,
      "alpha": 1.94e-06,
      "beta": 0.0036120642947444466,
      "alphaSlope": 0,
      "color": "#e0b64d",
      "hall": -7.2e-11,
      "nernst": 0,
      "righiLeduc": -0.003192,
      "magnetoresistance": 1.02e-05
    },
    "notes": "Approximate bulk room-temperature preset. Supplier resistivity at 20 C with the supplier's mean 0-100 C temperature coefficient (0.004 1/K, referred to 0 C), taken as a linear law: beta = 0.004/(1 + 0.004*26.85) at 300 K, and rho(300 K) = rho(20 C)*(1 + 0.004*26.85)/(1 + 0.004*20). Density, Cp and k are held constant. Seebeck is a representative constant from the cited thermopile table; alphaSlope=0 is an assumption. Not a wide-temperature or thin-film fit. Magnetic (3D): hall = -7.2e-11 m^3/C, the room-temperature value tabulated by LibreTexts (after Ulaby and Omar). righiLeduc = sigma*hall = -0.00319 1/T (Wiedemann-Franz law for the Hall components; electrons carry most of the heat). magnetoresistance = (sigma*hall)^2 = 1e-05 1/T^2, a Kohler-scale order-of-magnitude upper bound (zero for free electrons; the real value depends on the Fermi surface). nernst = 0: Mott-type estimates give |N| of order 1e-9 V/(K T) with a sign that is not established, negligible here.",
    "sources": [
      {
        "url": "https://www.goodfellow.com/global/gold-pellets-group",
        "properties": "rho, Cp, k, resistivity and temperature coefficient; reference temperatures as documented above."
      },
      {
        "url": "https://patents.google.com/patent/US8696989B2/en",
        "properties": "Table 1: representative Seebeck coefficient."
      },
      {
        "url": "https://eng.libretexts.org/Bookshelves/Materials_Science/Supplemental_Modules_(Materials_Science)/Electronic_Properties/Hall_Effect",
        "properties": "Table 1: room-temperature Hall coefficient of gold, -0.72e-10 m^3/C (after Ulaby and Omar)."
      },
      {
        "url": "https://doi.org/10.1103/PhysRevLett.84.2219",
        "properties": "Zhang et al. (2000): the Wiedemann-Franz law holds for the Hall components in copper, the basis of the Righi-Leduc estimate S = sigma*R_H."
      }
    ]
  },
  "Iron.json": {
    "format": "TE_2D_material",
    "version": 1,
    "referenceTemperature": 300,
    "units": {
      "rho": "kg/m^3",
      "Cp": "J/(kg K)",
      "k": "W/(m K)",
      "sigma": "S/m",
      "alpha": "V/K",
      "beta": "1/K",
      "alphaSlope": "V/K^2",
      "hall": "m^3/C",
      "nernst": "V/(K T)",
      "righiLeduc": "1/T",
      "magnetoresistance": "1/T^2"
    },
    "category": "Metals",
    "material": {
      "name": "Iron",
      "rho": 7870,
      "Cp": 444,
      "k": 80.4,
      "sigma": 9525650,
      "alpha": 1.37e-05,
      "beta": 0.00553415,
      "alphaSlope": 0,
      "color": "#8f7f78",
      "hall": 2.45e-11,
      "nernst": 0,
      "righiLeduc": 0.0002334,
      "magnetoresistance": 5.45e-08
    },
    "notes": "Approximate bulk room-temperature preset. Resistivity 10.1 uOhm cm at 20 \u00b0C with the supplier's mean 0-100 \u00b0C temperature coefficient (0.0065 1/K, referred to 0 \u00b0C), taken as a linear law and rebased to 300 K. Density, Cp and k are held constant. alpha = 19 uV/K against platinum (room temperature) plus -5.28 uV/K for platinum; alphaSlope = 0 is an assumption. Not a wide-temperature or thin-film fit. Magnetic (3D): hall is the tabulated room-temperature value. righiLeduc = sigma*hall (Wiedemann-Franz law for the Hall components). magnetoresistance = (sigma*hall)^2, a Kohler-scale order-of-magnitude upper bound. nernst = 0: negligible, of order 1e-9 V/(K T). Iron is ferromagnetic: hall is the ordinary coefficient only. The anomalous Hall effect, which follows the magnetization and is much larger at low field, is not modelled, so do not use this preset for quantitative Hall results.",
    "sources": [
      {
        "url": "https://www.goodfellow.com/global/iron-foil-group",
        "properties": "rho, Cp, k, resistivity at 20 \u00b0C, temperature coefficient (0-100 \u00b0C)."
      },
      {
        "url": "https://en.wikipedia.org/wiki/Seebeck_coefficient",
        "properties": "Room-temperature Seebeck coefficient relative to platinum."
      },
      {
        "url": "https://patents.google.com/patent/US8696989B2/en",
        "properties": "Table 1: Seebeck coefficient of platinum, -5.28 uV/K, used to convert to absolute values."
      },
      {
        "url": "https://web.archive.org/web/20141221212222/http://it.stlawu.edu/~koon/HallTable.html",
        "properties": "D. W. Koon, room-temperature Hall coefficients of the elements (Hurd, 1972, column)."
      },
      {
        "url": "https://doi.org/10.1103/PhysRevLett.84.2219",
        "properties": "Zhang et al. (2000): the Wiedemann-Franz law holds for the Hall components in copper, the basis of the Righi-Leduc estimate S = sigma*R_H."
      }
    ]
  },
  "Lead.json": {
    "format": "TE_2D_material",
    "version": 1,
    "referenceTemperature": 300,
    "units": {
      "rho": "kg/m^3",
      "Cp": "J/(kg K)",
      "k": "W/(m K)",
      "sigma": "S/m",
      "alpha": "V/K",
      "beta": "1/K",
      "alphaSlope": "V/K^2",
      "hall": "m^3/C",
      "nernst": "V/(K T)",
      "righiLeduc": "1/T",
      "magnetoresistance": "1/T^2"
    },
    "category": "Metals",
    "material": {
      "name": "Lead",
      "rho": 11350,
      "Cp": 129,
      "k": 35.3,
      "sigma": 4728860,
      "alpha": -1.28e-06,
      "beta": 0.00377436,
      "alphaSlope": 0,
      "color": "#6b6f86",
      "hall": 9e-12,
      "nernst": 0,
      "righiLeduc": 4.256e-05,
      "magnetoresistance": 1.81e-09
    },
    "notes": "Approximate bulk room-temperature preset. Resistivity 20.6 uOhm cm at 20 \u00b0C with the supplier's mean 0-100 \u00b0C temperature coefficient (0.0042 1/K, referred to 0 \u00b0C), taken as a linear law and rebased to 300 K. Density, Cp and k are held constant. alpha = 4 uV/K against platinum (room temperature) plus -5.28 uV/K for platinum; alphaSlope = 0 is an assumption. Not a wide-temperature or thin-film fit. Magnetic (3D): hall is the tabulated room-temperature value. righiLeduc = sigma*hall (Wiedemann-Franz law for the Hall components). magnetoresistance = (sigma*hall)^2, a Kohler-scale order-of-magnitude upper bound. nernst = 0: negligible, of order 1e-9 V/(K T). Cp is the molar heat capacity 26.650 J/(mol K) divided by the molar mass 207.2 g/mol; the supplier sheet lists 159 J/(kg K).",
    "sources": [
      {
        "url": "https://www.goodfellow.com/global/lead-foil-group",
        "properties": "rho, k, resistivity at 20 \u00b0C, temperature coefficient (0-100 \u00b0C)."
      },
      {
        "url": "https://en.wikipedia.org/wiki/Lead",
        "properties": "Molar heat capacity."
      },
      {
        "url": "https://en.wikipedia.org/wiki/Seebeck_coefficient",
        "properties": "Room-temperature Seebeck coefficient relative to platinum."
      },
      {
        "url": "https://patents.google.com/patent/US8696989B2/en",
        "properties": "Table 1: Seebeck coefficient of platinum, -5.28 uV/K, used to convert to absolute values."
      },
      {
        "url": "https://web.archive.org/web/20141221212222/http://it.stlawu.edu/~koon/HallTable.html",
        "properties": "D. W. Koon, room-temperature Hall coefficients of the elements (Hurd, 1972, column)."
      },
      {
        "url": "https://doi.org/10.1103/PhysRevLett.84.2219",
        "properties": "Zhang et al. (2000): the Wiedemann-Franz law holds for the Hall components in copper, the basis of the Righi-Leduc estimate S = sigma*R_H."
      }
    ]
  },
  "Manganin.json": {
    "format": "TE_2D_material",
    "version": 1,
    "referenceTemperature": 300,
    "units": {
      "rho": "kg/m^3",
      "Cp": "J/(kg K)",
      "k": "W/(m K)",
      "sigma": "S/m",
      "alpha": "V/K",
      "beta": "1/K",
      "alphaSlope": "V/K^2",
      "hall": "m^3/C",
      "nernst": "V/(K T)",
      "righiLeduc": "1/T",
      "magnetoresistance": "1/T^2"
    },
    "category": "Alloys",
    "material": {
      "name": "Manganin (CuMnNi)",
      "rho": 8400,
      "Cp": 410,
      "k": 22,
      "sigma": 2325550,
      "alpha": 8.3e-07,
      "beta": 2e-06,
      "alphaSlope": 0,
      "color": "#b98d5e",
      "hall": 0,
      "nernst": 0,
      "righiLeduc": 0,
      "magnetoresistance": 0
    },
    "notes": "Copper-manganese-nickel precision-resistor alloy. Resistivity 43 uOhm cm at 20 \u00b0C with a practically zero temperature coefficient (within 10 ppm/K). alpha = -1.0 uV/K against copper plus +1.83 uV/K for copper. Density, Cp and k are held constant; alphaSlope = 0 is an assumption. Magnetic (3D): no checked Hall coefficient was found for this alloy, so hall, nernst, righiLeduc and magnetoresistance = 0 switch the effects off; they are not measured zeros. Enter measured values before using it in a magnetic field.",
    "sources": [
      {
        "url": "https://www.isabellenhuette.com/hubfs/Files/Data-sheets/LE/Resistor/MANGANIN.pdf",
        "properties": "Density, Cp, k, resistivity, temperature coefficient and emf against copper."
      },
      {
        "url": "https://en.wikipedia.org/wiki/Electrical_resistivity_and_conductivity",
        "properties": "Resistivity and temperature coefficient at 20 \u00b0C."
      },
      {
        "url": "https://patents.google.com/patent/US8696989B2/en",
        "properties": "Table 1: Seebeck coefficient of copper (+1.83 uV/K) or platinum (-5.28 uV/K), used to convert to absolute values."
      }
    ]
  },
  "Molybdenum.json": {
    "format": "TE_2D_material",
    "version": 1,
    "referenceTemperature": 300,
    "units": {
      "rho": "kg/m^3",
      "Cp": "J/(kg K)",
      "k": "W/(m K)",
      "sigma": "S/m",
      "alpha": "V/K",
      "beta": "1/K",
      "alphaSlope": "V/K^2",
      "hall": "m^3/C",
      "nernst": "V/(K T)",
      "righiLeduc": "1/T",
      "magnetoresistance": "1/T^2"
    },
    "category": "Metals",
    "material": {
      "name": "Molybdenum",
      "rho": 10220,
      "Cp": 251,
      "k": 138,
      "sigma": 17075800,
      "alpha": 4.72e-06,
      "beta": 0.00389507,
      "alphaSlope": 0,
      "color": "#7fa0a8",
      "hall": 1.26e-10,
      "nernst": 0,
      "righiLeduc": 0.002152,
      "magnetoresistance": 4.63e-06
    },
    "notes": "Approximate bulk room-temperature preset. Resistivity 5.7 uOhm cm at 20 \u00b0C with the supplier's mean 0-100 \u00b0C temperature coefficient (0.00435 1/K, referred to 0 \u00b0C), taken as a linear law and rebased to 300 K. Density, Cp and k are held constant. alpha = 10 uV/K against platinum (room temperature) plus -5.28 uV/K for platinum; alphaSlope = 0 is an assumption. Not a wide-temperature or thin-film fit. Magnetic (3D): hall is the tabulated room-temperature value. righiLeduc = sigma*hall (Wiedemann-Franz law for the Hall components). magnetoresistance = (sigma*hall)^2, a Kohler-scale order-of-magnitude upper bound. nernst = 0: negligible, of order 1e-9 V/(K T).",
    "sources": [
      {
        "url": "https://www.goodfellow.com/global/molybdenum-foil-group",
        "properties": "rho, Cp, k, resistivity at 20 \u00b0C, temperature coefficient (0-100 \u00b0C)."
      },
      {
        "url": "https://en.wikipedia.org/wiki/Seebeck_coefficient",
        "properties": "Room-temperature Seebeck coefficient relative to platinum."
      },
      {
        "url": "https://patents.google.com/patent/US8696989B2/en",
        "properties": "Table 1: Seebeck coefficient of platinum, -5.28 uV/K, used to convert to absolute values."
      },
      {
        "url": "https://web.archive.org/web/20141221212222/http://it.stlawu.edu/~koon/HallTable.html",
        "properties": "D. W. Koon, room-temperature Hall coefficients of the elements (Hurd, 1972, column)."
      },
      {
        "url": "https://doi.org/10.1103/PhysRevLett.84.2219",
        "properties": "Zhang et al. (2000): the Wiedemann-Franz law holds for the Hall components in copper, the basis of the Righi-Leduc estimate S = sigma*R_H."
      }
    ]
  },
  "Nichrome_80_20.json": {
    "format": "TE_2D_material",
    "version": 1,
    "referenceTemperature": 300,
    "units": {
      "rho": "kg/m^3",
      "Cp": "J/(kg K)",
      "k": "W/(m K)",
      "sigma": "S/m",
      "alpha": "V/K",
      "beta": "1/K",
      "alphaSlope": "V/K^2",
      "hall": "m^3/C",
      "nernst": "V/(K T)",
      "righiLeduc": "1/T",
      "magnetoresistance": "1/T^2"
    },
    "category": "Alloys",
    "material": {
      "name": "Nichrome (80Ni-20Cr)",
      "rho": 8300,
      "Cp": 420,
      "k": 15,
      "sigma": 925292,
      "alpha": 5.83e-06,
      "beta": 9.993e-05,
      "alphaSlope": 0,
      "color": "#8a7f9c",
      "hall": 0,
      "nernst": 0,
      "righiLeduc": 0,
      "magnetoresistance": 0
    },
    "notes": "Heating-element and resistor alloy. Resistivity 108 uOhm cm at 20 \u00b0C; temperature coefficient 0.0001 1/K, the middle of the specified +50 to +150 ppm/K. alpha = +4.0 uV/K against copper plus +1.83 uV/K for copper. Published values differ (about +20 uV/K in general tables), because the coefficient depends on composition and heat treatment. Density, Cp and k are held constant; alphaSlope = 0 is an assumption. Magnetic (3D): no checked Hall coefficient was found for this alloy, so hall, nernst, righiLeduc and magnetoresistance = 0 switch the effects off; they are not measured zeros. Enter measured values before using it in a magnetic field.",
    "sources": [
      {
        "url": "https://www.isabellenhuette.com/hubfs/Files/Data-sheets/LE/Resistor/ISA-CHROM_80.pdf",
        "properties": "Density, Cp, k, resistivity, temperature coefficient and emf against copper."
      },
      {
        "url": "https://patents.google.com/patent/US8696989B2/en",
        "properties": "Table 1: Seebeck coefficient of copper (+1.83 uV/K) or platinum (-5.28 uV/K), used to convert to absolute values."
      },
      {
        "url": "https://en.wikipedia.org/wiki/Seebeck_coefficient",
        "properties": "Room-temperature Seebeck coefficient relative to platinum."
      }
    ]
  },
  "Nickel.json": {
    "format": "TE_2D_material",
    "version": 1,
    "referenceTemperature": 300,
    "units": {
      "rho": "kg/m^3",
      "Cp": "J/(kg K)",
      "k": "W/(m K)",
      "sigma": "S/m",
      "alpha": "V/K",
      "beta": "1/K",
      "alphaSlope": "V/K^2",
      "hall": "m^3/C",
      "nernst": "V/(K T)",
      "righiLeduc": "1/T",
      "magnetoresistance": "1/T^2"
    },
    "category": "Metals",
    "material": {
      "name": "Nickel",
      "rho": 8900,
      "Cp": 444,
      "k": 90.9,
      "sigma": 13921900,
      "alpha": -2.03e-05,
      "beta": 0.00575014,
      "alphaSlope": 0,
      "color": "#b9b48a",
      "hall": -6.1e-11,
      "nernst": 0,
      "righiLeduc": -0.0008492,
      "magnetoresistance": 7.21e-07
    },
    "notes": "Approximate bulk room-temperature preset. Resistivity 6.9 uOhm cm at 20 \u00b0C with the supplier's mean 0-100 \u00b0C temperature coefficient (0.0068 1/K, referred to 0 \u00b0C), taken as a linear law and rebased to 300 K. Density, Cp and k are held constant. alpha = -15 uV/K against platinum (room temperature) plus -5.28 uV/K for platinum; alphaSlope = 0 is an assumption. Not a wide-temperature or thin-film fit. Magnetic (3D): hall is the tabulated room-temperature value. righiLeduc = sigma*hall (Wiedemann-Franz law for the Hall components). magnetoresistance = (sigma*hall)^2, a Kohler-scale order-of-magnitude upper bound. nernst = 0: negligible, of order 1e-9 V/(K T). Nickel is ferromagnetic: hall is the ordinary coefficient only. The anomalous Hall effect, which follows the magnetization and is larger at low field, is not modelled, so do not use this preset for quantitative Hall results.",
    "sources": [
      {
        "url": "https://www.goodfellow.com/global/nickel-foil-group",
        "properties": "rho, Cp, k, resistivity at 20 \u00b0C, temperature coefficient (0-100 \u00b0C)."
      },
      {
        "url": "https://en.wikipedia.org/wiki/Seebeck_coefficient",
        "properties": "Room-temperature Seebeck coefficient relative to platinum."
      },
      {
        "url": "https://patents.google.com/patent/US8696989B2/en",
        "properties": "Table 1: Seebeck coefficient of platinum, -5.28 uV/K, used to convert to absolute values."
      },
      {
        "url": "https://web.archive.org/web/20141221212222/http://it.stlawu.edu/~koon/HallTable.html",
        "properties": "D. W. Koon, room-temperature Hall coefficients of the elements (Hurd, 1972, column)."
      },
      {
        "url": "https://doi.org/10.1103/PhysRevLett.84.2219",
        "properties": "Zhang et al. (2000): the Wiedemann-Franz law holds for the Hall components in copper, the basis of the Righi-Leduc estimate S = sigma*R_H."
      }
    ]
  },
  "Palladium.json": {
    "format": "TE_2D_material",
    "version": 1,
    "referenceTemperature": 300,
    "units": {
      "rho": "kg/m^3",
      "Cp": "J/(kg K)",
      "k": "W/(m K)",
      "sigma": "S/m",
      "alpha": "V/K",
      "beta": "1/K",
      "alphaSlope": "V/K^2",
      "hall": "m^3/C",
      "nernst": "V/(K T)",
      "righiLeduc": "1/T",
      "magnetoresistance": "1/T^2"
    },
    "category": "Metals",
    "material": {
      "name": "Palladium",
      "rho": 12000,
      "Cp": 244,
      "k": 71.8,
      "sigma": 9019870,
      "alpha": -1.1e-05,
      "beta": 0.00377436,
      "alphaSlope": 0,
      "color": "#a9a3c4",
      "hall": -7.7e-11,
      "nernst": 0,
      "righiLeduc": -0.0006945,
      "magnetoresistance": 4.82e-07
    },
    "notes": "Approximate bulk room-temperature preset. Resistivity 10.8 uOhm cm at 20 \u00b0C with the supplier's mean 0-100 \u00b0C temperature coefficient (0.0042 1/K, referred to 0 \u00b0C), taken as a linear law and rebased to 300 K. Density, Cp and k are held constant. alpha = -5.7 uV/K against platinum (mean over 0-100 \u00b0C) plus -5.28 uV/K for platinum; alphaSlope = 0 is an assumption. Not a wide-temperature or thin-film fit. Magnetic (3D): hall is the tabulated room-temperature value. righiLeduc = sigma*hall (Wiedemann-Franz law for the Hall components). magnetoresistance = (sigma*hall)^2, a Kohler-scale order-of-magnitude upper bound. nernst = 0: negligible, of order 1e-9 V/(K T).",
    "sources": [
      {
        "url": "https://www.goodfellow.com/global/palladium-foil-group",
        "properties": "rho, Cp, k, resistivity at 20 \u00b0C, temperature coefficient (0-100 \u00b0C) and thermal emf against platinum (0-100 \u00b0C)."
      },
      {
        "url": "https://patents.google.com/patent/US8696989B2/en",
        "properties": "Table 1: Seebeck coefficient of platinum, -5.28 uV/K, used to convert to absolute values."
      },
      {
        "url": "https://web.archive.org/web/20141221212222/http://it.stlawu.edu/~koon/HallTable.html",
        "properties": "D. W. Koon, room-temperature Hall coefficients of the elements (Hurd, 1972, column)."
      },
      {
        "url": "https://doi.org/10.1103/PhysRevLett.84.2219",
        "properties": "Zhang et al. (2000): the Wiedemann-Franz law holds for the Hall components in copper, the basis of the Righi-Leduc estimate S = sigma*R_H."
      }
    ]
  },
  "PbTe.json": {
    "format": "TE_2D_material",
    "version": 1,
    "referenceTemperature": 300,
    "units": {
      "rho": "kg/m^3",
      "Cp": "J/(kg K)",
      "k": "W/(m K)",
      "sigma": "S/m",
      "alpha": "V/K",
      "beta": "1/K",
      "alphaSlope": "V/K^2",
      "hall": "m^3/C",
      "nernst": "V/(K T)",
      "righiLeduc": "1/T",
      "magnetoresistance": "1/T^2"
    },
    "category": "Thermoelectrics and semimetals",
    "material": {
      "name": "PbTe (RT model)",
      "rho": 8160,
      "Cp": 151,
      "k": 1.46,
      "sigma": 61000.0,
      "alpha": 0.000187,
      "beta": 0,
      "alphaSlope": 0,
      "color": "#db8bad",
      "hall": 6.242e-07,
      "nernst": 1.74e-06,
      "righiLeduc": 0.00883,
      "magnetoresistance": 0.000355
    },
    "notes": "Representative positive-Seebeck PbTe model from Bethke et al., Table 1 (mostly 293 K), held constant at nominal 300 K. beta=0 and alphaSlope=0 are assumptions. Doping, processing and temperature alter actual PbTe properties; this is not a high-temperature material fit. Magnetic (3D): hall = +1/(n e) (Hall factor 1). nernst, magnetoresistance and righiLeduc are estimates from the single-parabolic-band Boltzmann model with Fermi-Dirac statistics and acoustic-phonon scattering (tau proportional to E^-1/2), at reduced Fermi level 0.30 fitted to this file's Seebeck coefficient: Hall factor 1.13, Hall mobility 429 cm^2/Vs; nernst = (kB/e)*mu_H*[<tau x>/<tau> - <tau^2 x>/<tau^2>] = 1.74e-06 V/(K T); magnetoresistance = 0.000355 1/T^2; righiLeduc = (kappa_e/kappa)*mu_H = 0.00883 1/T with kappa_e = L*sigma*T, L = 1.64e-08 W Ohm/K^2. Signs follow E_y = N*B*dT/dx, the historical 'Gerlach' convention, in which bismuth is negative; the 'vortex' convention used for superconductors has the opposite sign. These are order-of-magnitude estimates: multiple anisotropic valleys and mixed scattering change them. Replace them with measured values when available.",
    "sources": [
      {
        "url": "https://journals.plos.org/plosone/article?id=10.1371/journal.pone.0151708",
        "properties": "Table 1: rho, Cp, k, sigma and Seebeck. Model at nominal 300 K approximates the tabulated near-room-temperature values."
      }
    ]
  },
  "Platinum.json": {
    "format": "TE_2D_material",
    "version": 1,
    "referenceTemperature": 300,
    "units": {
      "rho": "kg/m^3",
      "Cp": "J/(kg K)",
      "k": "W/(m K)",
      "sigma": "S/m",
      "alpha": "V/K",
      "beta": "1/K",
      "alphaSlope": "V/K^2",
      "hall": "m^3/C",
      "nernst": "V/(K T)",
      "righiLeduc": "1/T",
      "magnetoresistance": "1/T^2"
    },
    "category": "Metals",
    "material": {
      "name": "Platinum",
      "rho": 21450,
      "Cp": 133,
      "k": 71.6,
      "sigma": 9222165.2936712,
      "alpha": -5.28e-06,
      "beta": 0.0035467024714725694,
      "alphaSlope": 0,
      "color": "#b5bbce",
      "hall": -2.4e-11,
      "nernst": 0,
      "righiLeduc": -0.0002213,
      "magnetoresistance": 4.9e-08
    },
    "notes": "Approximate bulk room-temperature preset. Supplier resistivity at 20 C with the supplier's mean 0-100 C temperature coefficient (0.00392 1/K, referred to 0 C), taken as a linear law: beta = 0.00392/(1 + 0.00392*26.85) at 300 K, and rho(300 K) = rho(20 C)*(1 + 0.00392*26.85)/(1 + 0.00392*20). Density, Cp and k are held constant. Seebeck is a representative constant from the cited thermopile table; alphaSlope=0 is an assumption. Not a wide-temperature or thin-film fit. Magnetic (3D): hall = -2.4e-11 m^3/C, an approximate value from Hall-coefficient compilations (e.g. Hurd, 1972) that could not be checked against a primary source: confirm before quantitative use. righiLeduc = sigma*hall = -0.000221 1/T (Wiedemann-Franz law for the Hall components; electrons carry most of the heat). magnetoresistance = (sigma*hall)^2 = 4.9e-08 1/T^2, a Kohler-scale order-of-magnitude upper bound (zero for free electrons; the real value depends on the Fermi surface). nernst = 0: Mott-type estimates give |N| of order 1e-9 V/(K T) with a sign that is not established, negligible here.",
    "sources": [
      {
        "url": "https://www.goodfellow.com/global/platinum-powder-group",
        "properties": "rho, Cp, k, resistivity and temperature coefficient; reference temperatures as documented above."
      },
      {
        "url": "https://patents.google.com/patent/US8696989B2/en",
        "properties": "Table 1: representative Seebeck coefficient."
      },
      {
        "url": "https://doi.org/10.1103/PhysRevLett.84.2219",
        "properties": "Zhang et al. (2000): the Wiedemann-Franz law holds for the Hall components in copper, the basis of the Righi-Leduc estimate S = sigma*R_H."
      }
    ]
  },
  "Polyimide.json": {
    "format": "TE_2D_material",
    "version": 1,
    "referenceTemperature": 300,
    "units": {
      "rho": "kg/m^3",
      "Cp": "J/(kg K)",
      "k": "W/(m K)",
      "sigma": "S/m",
      "alpha": "V/K",
      "beta": "1/K",
      "alphaSlope": "V/K^2",
      "hall": "m^3/C",
      "nernst": "V/(K T)",
      "righiLeduc": "1/T",
      "magnetoresistance": "1/T^2"
    },
    "category": "Insulators",
    "material": {
      "name": "Polyimide (Kapton HN)",
      "rho": 1420,
      "Cp": 1090,
      "k": 0.12,
      "sigma": 1e-14,
      "alpha": 0,
      "beta": 0,
      "alphaSlope": 0,
      "color": "#d98f3d",
      "hall": 0,
      "nernst": 0,
      "righiLeduc": 0,
      "magnetoresistance": 0
    },
    "notes": "Polyimide film at 23 \u00b0C, data sheet values. The volume resistivity is of order 1e17 ohm cm: sigma = 1e-14 S/m is an upper bound; any value this small behaves as an ideal electrical insulator in this app. The NIST fits at 300 K give k = 0.19 W/(m K) and Cp = 755 J/(kg K), a measure of the spread between films and methods. Density, Cp and k are held constant. alpha, beta and alphaSlope = 0 are modeling assumptions. Magnetic (3D): hall, nernst, righiLeduc and magnetoresistance = 0: an insulator carries no current, so these coefficients have no effect.",
    "sources": [
      {
        "url": "https://www.epectec.com/downloads/DuPont-Kapton-HN-Polyimide-Film.pdf",
        "properties": "Density, k, specific heat and volume resistivity."
      },
      {
        "url": "https://trc.nist.gov/cryogenics/materials/Polyimide%20Kapton/PolyimideKapton_rev.htm",
        "properties": "k and Cp fits, used for the comparison."
      }
    ]
  },
  "PTFE.json": {
    "format": "TE_2D_material",
    "version": 1,
    "referenceTemperature": 300,
    "units": {
      "rho": "kg/m^3",
      "Cp": "J/(kg K)",
      "k": "W/(m K)",
      "sigma": "S/m",
      "alpha": "V/K",
      "beta": "1/K",
      "alphaSlope": "V/K^2",
      "hall": "m^3/C",
      "nernst": "V/(K T)",
      "righiLeduc": "1/T",
      "magnetoresistance": "1/T^2"
    },
    "category": "Insulators",
    "material": {
      "name": "PTFE (Teflon)",
      "rho": 2200,
      "Cp": 1030,
      "k": 0.273,
      "sigma": 1e-14,
      "alpha": 0,
      "beta": 0,
      "alphaSlope": 0,
      "color": "#e6e9ee",
      "hall": 0,
      "nernst": 0,
      "righiLeduc": 0,
      "magnetoresistance": 0
    },
    "notes": "Polytetrafluoroethylene. k and Cp are the NIST fits evaluated at 300 K. The volume resistivity is above 1e18 ohm cm: sigma = 1e-14 S/m is an upper bound; any value this small behaves as an ideal electrical insulator in this app. A phase transition near 19 \u00b0C raises the apparent Cp around that temperature, which a constant does not describe. Density, Cp and k are held constant. alpha, beta and alphaSlope = 0 are modeling assumptions. Magnetic (3D): hall, nernst, righiLeduc and magnetoresistance = 0: an insulator carries no current, so these coefficients have no effect.",
    "sources": [
      {
        "url": "https://trc.nist.gov/cryogenics/materials/Teflon/Teflon_rev.htm",
        "properties": "k and Cp fits, 4-300 K."
      },
      {
        "url": "https://en.wikipedia.org/wiki/Polytetrafluoroethylene",
        "properties": "Density."
      },
      {
        "url": "https://en.wikipedia.org/wiki/Electrical_resistivity_and_conductivity",
        "properties": "Resistivity of PTFE."
      }
    ]
  },
  "Si_n_1e15.json": {
    "format": "TE_2D_material",
    "version": 1,
    "referenceTemperature": 300,
    "units": {
      "rho": "kg/m^3",
      "Cp": "J/(kg K)",
      "k": "W/(m K)",
      "sigma": "S/m",
      "alpha": "V/K",
      "beta": "1/K",
      "alphaSlope": "V/K^2",
      "hall": "m^3/C",
      "nernst": "V/(K T)",
      "righiLeduc": "1/T",
      "magnetoresistance": "1/T^2"
    },
    "category": "Semiconductors",
    "material": {
      "name": "Si n-type, 1e15 cm-3",
      "rho": 2329,
      "Cp": 700,
      "k": 130,
      "sigma": 21.55,
      "alpha": -0.00143,
      "beta": 0.008,
      "alphaSlope": 2e-06,
      "hall": -0.006242,
      "nernst": 6.83e-06,
      "righiLeduc": -1.17e-07,
      "magnetoresistance": 0.00686,
      "color": "#8ea9c1"
    },
    "notes": "Model preset: n-type Si with 1e+15 donors/cm^3, fully ionized, at 300 K. rho, Cp and k are the Ioffe room-temperature values (k is for pure Si; other sources give up to about 150 W/(m K); heavy doping lowers k by tens of percent, not included). Mobility 1345 cm^2/Vs from the Caughey-Thomas fit; sigma = n e mu. alpha and alphaSlope are measured and include phonon drag: four crystals of Geballe and Hull (1955) with a net doping of 1.7e14 to 2e16 cm^-3, brought to this doping with kB/e = 86 uV/K per e-fold, give -1.38 to -1.47 mV/K. Zhou et al. (2021) measured about 10 % less, -1.3 mV/K at 4.1 ohm cm. The magnitude falls as the temperature rises, because phonon drag does, but ever more slowly. alphaSlope is the slope of the measured curves at 300 K, so the linear law gives too little on both sides: up to 4 % from 250 to 350 K, about 14 % at 200 K and an estimated 4 to 8 % at 400 K. It reaches zero at 1015 K. beta = 0.008 1/K linearizes the lattice mobility law T^-2.4 at 300 K (electrons T^-2.4, holes T^-2.2). Magnetic (3D): hall = -1/(n e) (Hall factor 1). nernst, magnetoresistance and righiLeduc are estimates from the single-parabolic-band Boltzmann model with Fermi-Dirac statistics and acoustic-phonon scattering (tau proportional to E^-1/2) at the reduced Fermi level of this doping, -10.37: Hall factor 1.18, Hall mobility 1585 cm^2/Vs; nernst = (kB/e)*mu_H*[<tau x>/<tau> - <tau^2 x>/<tau^2>] = 6.83e-06 V/(K T); magnetoresistance = 0.00686 1/T^2; righiLeduc = (kappa_e/kappa)*mu_H = -1.17e-07 1/T with kappa_e = L*sigma*T, L = 1.49e-08 W Ohm/K^2. Signs follow E_y = N*B*dT/dx, the historical 'Gerlach' convention, in which bismuth is negative; the 'vortex' convention used for superconductors has the opposite sign. These are order-of-magnitude estimates: multiple anisotropic valleys and mixed scattering change them. Replace them with measured values when available.",
    "sources": [
      {
        "url": "http://www.ioffe.ru/SVA/NSM/Semicond/Si/",
        "properties": "Ioffe NSM archive, Si basic and thermal parameters at 300 K: density 2.329 g/cm^3, specific heat 0.7 J/(g K), thermal conductivity 1.3 W/(cm K), effective densities of states Nc = 3.2e19 and Nv = 1.8e19 cm^-3."
      },
      {
        "url": "http://www.ioffe.ru/SVA/NSM/Semicond/Si/electric.html",
        "properties": "Lattice mobilities (electrons <= 1400, holes <= 450 cm^2/Vs), mobility versus doping and measured Hall factors versus doping at 300 K."
      },
      {
        "url": "https://doi.org/10.1109/PROC.1967.6123",
        "properties": "Caughey and Thomas (1967) mobility fit for Si at 300 K: electrons 92 + 1268/(1 + (N/1.3e17)^0.91), holes 47.7 + 447.3/(1 + (N/6.3e16)^0.76) cm^2/Vs."
      },
      {
        "url": "https://doi.org/10.1103/PhysRev.98.940",
        "properties": "Geballe and Hull (1955), Seebeck Effect in Silicon: measured on single crystals from low to high doping. Read from the plots in the papers listed below, not from the original."
      },
      {
        "url": "https://doi.org/10.1103/PhysRevB.94.085204",
        "properties": "Fiorentini and Bonini (2016), Fig. 5 and 7: the n-type crystals of Geballe and Hull at 300 K, and the crystal with a net doping of 1.75e14 cm^-3 from 200 to 350 K."
      },
      {
        "url": "https://arxiv.org/abs/1508.07858",
        "properties": "Zhou et al., PNAS 112, 14777 (2015), Fig. 1 and S2: the same crystals at 200 and 300 K, and the one with a net doping of 2.8e14 cm^-3 from 50 to 300 K."
      },
      {
        "url": "https://doi.org/10.1038/s41563-020-00884-2",
        "properties": "Zhou et al., Nature Materials 20, 463 (2021), Extended Data Table 1: n-type wafer, -1.3 mV/K at 4.1 ohm cm."
      },
      {
        "url": "https://www.iue.tuwien.ac.at/phd/mwagner/node47.html",
        "properties": "Wagner, thesis, TU Wien (2007), Fig. 3.8: the curve above 300 K that Kells (1994) derived for 1e15 donors/cm^3 from the data of Geballe and Hull (extrapolated from 350 K on)."
      }
    ]
  },
  "Si_n_1e19.json": {
    "format": "TE_2D_material",
    "version": 1,
    "referenceTemperature": 300,
    "units": {
      "rho": "kg/m^3",
      "Cp": "J/(kg K)",
      "k": "W/(m K)",
      "sigma": "S/m",
      "alpha": "V/K",
      "beta": "1/K",
      "alphaSlope": "V/K^2",
      "hall": "m^3/C",
      "nernst": "V/(K T)",
      "righiLeduc": "1/T",
      "magnetoresistance": "1/T^2"
    },
    "category": "Semiconductors",
    "material": {
      "name": "Si n-type, 1e19 cm-3",
      "rho": 2329,
      "Cp": 700,
      "k": 130,
      "sigma": 18570.0,
      "alpha": -0.00047,
      "beta": 0,
      "alphaSlope": -1e-07,
      "hall": -6.242e-07,
      "nernst": 5.67e-07,
      "righiLeduc": -8.86e-06,
      "magnetoresistance": 4.36e-05,
      "color": "#5f7f9e"
    },
    "notes": "Model preset: n-type Si with 1e+19 donors/cm^3, fully ionized, at 300 K. rho, Cp and k are the Ioffe room-temperature values (k is for pure Si; other sources give up to about 150 W/(m K); heavy doping lowers k by tens of percent, not included). Mobility 115.9 cm^2/Vs from the Caughey-Thomas fit; sigma = n e mu. alpha and alphaSlope are measured and include phonon drag: crystals of Geballe and Hull (1955) with 2.2e18 and 2.7e19 donors/cm^3, interpolated in the logarithm of the doping, give -0.47 mV/K. An arsenic-doped wafer of Guralnik et al. (2022) with 4.6 mohm cm (this preset: 5.4) gives -0.435 mV/K. Other crystals give -0.33 to -0.63 mV/K, most of them -0.42 to -0.52. The slope is small and probably negative: it is positive at 2e18 and negative at 3e19 donors/cm^3, and -0.1 to -0.3 uV/K^2 in the curve that Kells (1994) derived for this doping. beta = 0: the impurity-limited mobility changes little near 300 K. Magnetic (3D): hall = -1/(n e) (Hall factor 1). nernst, magnetoresistance and righiLeduc are estimates from the single-parabolic-band Boltzmann model with Fermi-Dirac statistics and acoustic-phonon scattering (tau proportional to E^-1/2) at the reduced Fermi level of this doping, -1.05: Hall factor 1.16, Hall mobility 134 cm^2/Vs; nernst = (kB/e)*mu_H*[<tau x>/<tau> - <tau^2 x>/<tau^2>] = 5.67e-07 V/(K T); magnetoresistance = 4.36e-05 1/T^2; righiLeduc = (kappa_e/kappa)*mu_H = -8.86e-06 1/T with kappa_e = L*sigma*T, L = 1.54e-08 W Ohm/K^2. Signs follow E_y = N*B*dT/dx, the historical 'Gerlach' convention, in which bismuth is negative; the 'vortex' convention used for superconductors has the opposite sign. These are order-of-magnitude estimates: multiple anisotropic valleys and mixed scattering change them; at this doping ionized-impurity scattering limits the mobility and would make the Nernst coefficient smaller or negative, so its value mainly indicates the magnitude. Replace them with measured values when available.",
    "sources": [
      {
        "url": "http://www.ioffe.ru/SVA/NSM/Semicond/Si/",
        "properties": "Ioffe NSM archive, Si basic and thermal parameters at 300 K: density 2.329 g/cm^3, specific heat 0.7 J/(g K), thermal conductivity 1.3 W/(cm K), effective densities of states Nc = 3.2e19 and Nv = 1.8e19 cm^-3."
      },
      {
        "url": "http://www.ioffe.ru/SVA/NSM/Semicond/Si/electric.html",
        "properties": "Lattice mobilities (electrons <= 1400, holes <= 450 cm^2/Vs), mobility versus doping and measured Hall factors versus doping at 300 K."
      },
      {
        "url": "https://doi.org/10.1109/PROC.1967.6123",
        "properties": "Caughey and Thomas (1967) mobility fit for Si at 300 K: electrons 92 + 1268/(1 + (N/1.3e17)^0.91), holes 47.7 + 447.3/(1 + (N/6.3e16)^0.76) cm^2/Vs."
      },
      {
        "url": "https://doi.org/10.1103/PhysRev.98.940",
        "properties": "Geballe and Hull (1955), Seebeck Effect in Silicon: measured on single crystals from low to high doping. Read from the plots in the papers listed below, not from the original."
      },
      {
        "url": "https://arxiv.org/abs/2010.01232",
        "properties": "Ma, Gelda, Valavala and Sinha, J. Appl. Phys. 128, 115109 (2020), Fig. 4: the crystals of Geballe and Hull with 2.2e18 and 2.7e19 donors/cm^3, measured between 190 and 330 K."
      },
      {
        "url": "https://arxiv.org/abs/1508.07858",
        "properties": "Zhou et al., PNAS 112, 14777 (2015), Fig. 1: the same crystals at 200 and 300 K."
      },
      {
        "url": "https://doi.org/10.1088/1361-6501/ac88ea",
        "properties": "Guralnik et al., Meas. Sci. Technol. 33, 125001 (2022), Table 1: n-type wafers, -0.310 mV/K at 2.69, -0.349 mV/K at 3.11 and -0.435 mV/K at 4.59 mohm cm."
      },
      {
        "url": "https://www.iue.tuwien.ac.at/phd/mwagner/node47.html",
        "properties": "Wagner, thesis, TU Wien (2007), Fig. 3.8: the curve above 300 K that Kells (1994) derived for 1e19 donors/cm^3 from the data of Geballe and Hull."
      },
      {
        "url": "https://doi.org/10.1002/pssa.201700307",
        "properties": "Bennett, Phys. Status Solidi A 214, 1700307 (2017): n-type crystals of many dopings, the lower end of the range in the notes."
      },
      {
        "url": "https://doi.org/10.1038/s41598-023-40685-6",
        "properties": "Hase et al., Scientific Reports 13, 13463 (2023): phosphorus-doped crystals up to 7e18 donors/cm^3, the upper end of the range in the notes."
      }
    ]
  },
  "Si_p_1e15.json": {
    "format": "TE_2D_material",
    "version": 1,
    "referenceTemperature": 300,
    "units": {
      "rho": "kg/m^3",
      "Cp": "J/(kg K)",
      "k": "W/(m K)",
      "sigma": "S/m",
      "alpha": "V/K",
      "beta": "1/K",
      "alphaSlope": "V/K^2",
      "hall": "m^3/C",
      "nernst": "V/(K T)",
      "righiLeduc": "1/T",
      "magnetoresistance": "1/T^2"
    },
    "category": "Semiconductors",
    "material": {
      "name": "Si p-type, 1e15 cm-3",
      "rho": 2329,
      "Cp": 700,
      "k": 130,
      "sigma": 7.6359,
      "alpha": 0.00152,
      "beta": 0.00733,
      "alphaSlope": -2.7e-06,
      "hall": 0.006242,
      "nernst": 2.42e-06,
      "righiLeduc": 1.47e-08,
      "magnetoresistance": 0.000862,
      "color": "#c1a98e"
    },
    "notes": "Model preset: p-type Si with 1e+15 acceptors/cm^3, fully ionized, at 300 K. rho, Cp and k are the Ioffe room-temperature values (k is for pure Si; other sources give up to about 150 W/(m K); heavy doping lowers k by tens of percent, not included). Mobility 476.6 cm^2/Vs from the Caughey-Thomas fit; sigma = n e mu. alpha and alphaSlope are measured and include phonon drag: the crystal of Geballe and Hull (1955) with a net doping of 8.1e14 cm^-3, brought to this doping with kB/e = 86 uV/K per e-fold. Zhou et al. (2021) measured 10 to 15 % less, 1.3 mV/K at 9.9 ohm cm. alpha falls as the temperature rises, because phonon drag does, but ever more slowly. alphaSlope is the slope of the measured curves at 300 K, so the linear law gives too little on both sides: up to 5 % from 250 to 350 K, about 16 % at 200 K and an estimated 6 to 9 % at 400 K. It reaches zero at 863 K. beta = 0.00733 1/K linearizes the lattice mobility law T^-2.2 at 300 K (electrons T^-2.4, holes T^-2.2). Magnetic (3D): hall = +1/(n e) (Hall factor 1). nernst, magnetoresistance and righiLeduc are estimates from the single-parabolic-band Boltzmann model with Fermi-Dirac statistics and acoustic-phonon scattering (tau proportional to E^-1/2) at the reduced Fermi level of this doping, -9.80: Hall factor 1.18, Hall mobility 561 cm^2/Vs; nernst = (kB/e)*mu_H*[<tau x>/<tau> - <tau^2 x>/<tau^2>] = 2.42e-06 V/(K T); magnetoresistance = 0.000862 1/T^2; righiLeduc = (kappa_e/kappa)*mu_H = 1.47e-08 1/T with kappa_e = L*sigma*T, L = 1.49e-08 W Ohm/K^2. Signs follow E_y = N*B*dT/dx, the historical 'Gerlach' convention, in which bismuth is negative; the 'vortex' convention used for superconductors has the opposite sign. These are order-of-magnitude estimates: multiple anisotropic valleys and mixed scattering change them. Replace them with measured values when available.",
    "sources": [
      {
        "url": "http://www.ioffe.ru/SVA/NSM/Semicond/Si/",
        "properties": "Ioffe NSM archive, Si basic and thermal parameters at 300 K: density 2.329 g/cm^3, specific heat 0.7 J/(g K), thermal conductivity 1.3 W/(cm K), effective densities of states Nc = 3.2e19 and Nv = 1.8e19 cm^-3."
      },
      {
        "url": "http://www.ioffe.ru/SVA/NSM/Semicond/Si/electric.html",
        "properties": "Lattice mobilities (electrons <= 1400, holes <= 450 cm^2/Vs), mobility versus doping and measured Hall factors versus doping at 300 K."
      },
      {
        "url": "https://doi.org/10.1109/PROC.1967.6123",
        "properties": "Caughey and Thomas (1967) mobility fit for Si at 300 K: electrons 92 + 1268/(1 + (N/1.3e17)^0.91), holes 47.7 + 447.3/(1 + (N/6.3e16)^0.76) cm^2/Vs."
      },
      {
        "url": "https://doi.org/10.1103/PhysRev.98.940",
        "properties": "Geballe and Hull (1955), Seebeck Effect in Silicon: measured on single crystals from low to high doping. Read from the plots in the papers listed below, not from the original."
      },
      {
        "url": "https://arxiv.org/abs/1508.07858",
        "properties": "Zhou et al., PNAS 112, 14777 (2015), Fig. S2: the crystal of Geballe and Hull with a net doping of 8.1e14 cm^-3 from 80 to 300 K."
      },
      {
        "url": "https://doi.org/10.1038/s41563-020-00884-2",
        "properties": "Zhou et al., Nature Materials 20, 463 (2021), Extended Data Table 1: p-type wafer, 1.3 mV/K at 9.9 ohm cm."
      },
      {
        "url": "https://www.iue.tuwien.ac.at/phd/mwagner/node47.html",
        "properties": "Wagner, thesis, TU Wien (2007), Fig. 3.7: the curve above 300 K that Kells (1994) derived for 1e15 acceptors/cm^3 from the data of Geballe and Hull (extrapolated from 350 K on)."
      }
    ]
  },
  "Si_p_1e19.json": {
    "format": "TE_2D_material",
    "version": 1,
    "referenceTemperature": 300,
    "units": {
      "rho": "kg/m^3",
      "Cp": "J/(kg K)",
      "k": "W/(m K)",
      "sigma": "S/m",
      "alpha": "V/K",
      "beta": "1/K",
      "alphaSlope": "V/K^2",
      "hall": "m^3/C",
      "nernst": "V/(K T)",
      "righiLeduc": "1/T",
      "magnetoresistance": "1/T^2"
    },
    "category": "Semiconductors",
    "material": {
      "name": "Si p-type, 1e19 cm-3",
      "rho": 2329,
      "Cp": 700,
      "k": 130,
      "sigma": 9134.1,
      "alpha": 0.00058,
      "beta": 0,
      "alphaSlope": -6e-07,
      "hall": 6.242e-07,
      "nernst": 2.71e-07,
      "righiLeduc": 2.17e-06,
      "magnetoresistance": 9.44e-06,
      "color": "#9e7f5f"
    },
    "notes": "Model preset: p-type Si with 1e+19 acceptors/cm^3, fully ionized, at 300 K. rho, Cp and k are the Ioffe room-temperature values (k is for pure Si; other sources give up to about 150 W/(m K); heavy doping lowers k by tens of percent, not included). Mobility 57.01 cm^2/Vs from the Caughey-Thomas fit; sigma = n e mu. alpha and alphaSlope are measured and include phonon drag: crystals of Geballe and Hull (1955) with 1.0e18 and 1.5e19 acceptors/cm^3, interpolated in the logarithm of the doping, give 0.57 mV/K, and wafers of Guralnik et al. (2022), interpolated to this conductivity, 0.58 mV/K. Other measurements give 0.37 to 0.62 mV/K. The slope is uncertain: -0.4 to -1 uV/K^2, and -0.5 to -0.8 in the curve that Kells (1994) derived for this doping. beta = 0: the impurity-limited mobility changes little near 300 K. Magnetic (3D): hall = +1/(n e) (Hall factor 1). nernst, magnetoresistance and righiLeduc are estimates from the single-parabolic-band Boltzmann model with Fermi-Dirac statistics and acoustic-phonon scattering (tau proportional to E^-1/2) at the reduced Fermi level of this doping, -0.39: Hall factor 1.14, Hall mobility 65 cm^2/Vs; nernst = (kB/e)*mu_H*[<tau x>/<tau> - <tau^2 x>/<tau^2>] = 2.71e-07 V/(K T); magnetoresistance = 9.44e-06 1/T^2; righiLeduc = (kappa_e/kappa)*mu_H = 2.17e-06 1/T with kappa_e = L*sigma*T, L = 1.58e-08 W Ohm/K^2. Signs follow E_y = N*B*dT/dx, the historical 'Gerlach' convention, in which bismuth is negative; the 'vortex' convention used for superconductors has the opposite sign. These are order-of-magnitude estimates: multiple anisotropic valleys and mixed scattering change them; at this doping ionized-impurity scattering limits the mobility and would make the Nernst coefficient smaller or negative, so its value mainly indicates the magnitude. Replace them with measured values when available.",
    "sources": [
      {
        "url": "http://www.ioffe.ru/SVA/NSM/Semicond/Si/",
        "properties": "Ioffe NSM archive, Si basic and thermal parameters at 300 K: density 2.329 g/cm^3, specific heat 0.7 J/(g K), thermal conductivity 1.3 W/(cm K), effective densities of states Nc = 3.2e19 and Nv = 1.8e19 cm^-3."
      },
      {
        "url": "http://www.ioffe.ru/SVA/NSM/Semicond/Si/electric.html",
        "properties": "Lattice mobilities (electrons <= 1400, holes <= 450 cm^2/Vs), mobility versus doping and measured Hall factors versus doping at 300 K."
      },
      {
        "url": "https://doi.org/10.1109/PROC.1967.6123",
        "properties": "Caughey and Thomas (1967) mobility fit for Si at 300 K: electrons 92 + 1268/(1 + (N/1.3e17)^0.91), holes 47.7 + 447.3/(1 + (N/6.3e16)^0.76) cm^2/Vs."
      },
      {
        "url": "https://doi.org/10.1103/PhysRev.98.940",
        "properties": "Geballe and Hull (1955), Seebeck Effect in Silicon: measured on single crystals from low to high doping. Read from the plots in the papers listed below, not from the original."
      },
      {
        "url": "https://doi.org/10.1103/PhysRevB.107.L081202",
        "properties": "Li, Protik, Ravichandran and Broido (2023), Fig. 1a: the p-type crystals of Geballe and Hull at 300 K."
      },
      {
        "url": "https://arxiv.org/abs/1408.0274",
        "properties": "Shi, Nanoscale Microscale Thermophys. Eng. 16, 79 (2012), Fig. 8: the crystals of Geballe and Hull with 1.0e18 and 1.5e19 acceptors/cm^3 as functions of temperature."
      },
      {
        "url": "https://doi.org/10.1088/1361-6501/ac88ea",
        "properties": "Guralnik et al., Meas. Sci. Technol. 33, 125001 (2022), Table 1: p-type wafers, 0.578 mV/K at 10.70 and 0.632 mV/K at 13.25 mohm cm."
      },
      {
        "url": "https://www.iue.tuwien.ac.at/phd/mwagner/node47.html",
        "properties": "Wagner, thesis, TU Wien (2007), Fig. 3.7: the curve above 300 K that Kells (1994) derived for 1e19 acceptors/cm^3 from the data of Geballe and Hull."
      },
      {
        "url": "https://doi.org/10.1021/acs.nanolett.5b00267",
        "properties": "Sadhu et al., Nano Letters 15, 3159 (2015): bulk p-type samples, the lower end of the range in the notes."
      },
      {
        "url": "https://doi.org/10.1007/s11664-013-2508-0",
        "properties": "Stranz et al., J. Electron. Mater. 42, 2381 (2013): p-type crystals with 5e18 and 8.1e19 acceptors/cm^3, the upper end of the range in the notes."
      },
      {
        "url": "https://doi.org/10.7567/JJAP.54.071301",
        "properties": "Ohishi et al., Jpn. J. Appl. Phys. 54, 071301 (2015): p-type crystals, 0.51 mV/K at 6.3e18 and 0.17 mV/K at 1.2e20 holes/cm^3."
      }
    ]
  },
  "Silver.json": {
    "format": "TE_2D_material",
    "version": 1,
    "referenceTemperature": 300,
    "units": {
      "rho": "kg/m^3",
      "Cp": "J/(kg K)",
      "k": "W/(m K)",
      "sigma": "S/m",
      "alpha": "V/K",
      "beta": "1/K",
      "alphaSlope": "V/K^2",
      "hall": "m^3/C",
      "nernst": "V/(K T)",
      "righiLeduc": "1/T",
      "magnetoresistance": "1/T^2"
    },
    "category": "Metals",
    "material": {
      "name": "Silver",
      "rho": 10500,
      "Cp": 237,
      "k": 429,
      "sigma": 59797600,
      "alpha": 1.22e-06,
      "beta": 0.00369341,
      "alphaSlope": 0,
      "color": "#c9d3da",
      "hall": -8.7e-11,
      "nernst": 0,
      "righiLeduc": -0.005202,
      "magnetoresistance": 2.71e-05
    },
    "notes": "Approximate bulk room-temperature preset. Resistivity 1.63 uOhm cm at 20 \u00b0C with the supplier's mean 0-100 \u00b0C temperature coefficient (0.0041 1/K, referred to 0 \u00b0C), taken as a linear law and rebased to 300 K. Density, Cp and k are held constant. alpha = 6.5 uV/K against platinum (room temperature) plus -5.28 uV/K for platinum; alphaSlope = 0 is an assumption. Not a wide-temperature or thin-film fit. Magnetic (3D): hall is the tabulated room-temperature value. righiLeduc = sigma*hall (Wiedemann-Franz law for the Hall components). magnetoresistance = (sigma*hall)^2, a Kohler-scale order-of-magnitude upper bound. nernst = 0: negligible, of order 1e-9 V/(K T). The Hall coefficient is a published measurement (1969) quoted from the indexed extract of the paper; the full text was not checked.",
    "sources": [
      {
        "url": "https://www.goodfellow.com/global/silver-foil-group",
        "properties": "rho, Cp, k, resistivity at 20 \u00b0C, temperature coefficient (0-100 \u00b0C)."
      },
      {
        "url": "https://en.wikipedia.org/wiki/Seebeck_coefficient",
        "properties": "Room-temperature Seebeck coefficient relative to platinum."
      },
      {
        "url": "https://patents.google.com/patent/US8696989B2/en",
        "properties": "Table 1: Seebeck coefficient of platinum, -5.28 uV/K, used to convert to absolute values."
      },
      {
        "url": "https://phaidra.univie.ac.at/api/object/o:104020/download",
        "properties": "The Hall coefficient and the ideal resistivity of the noble metals at high temperatures (1969): silver, -8.70e-11 m^3/C."
      },
      {
        "url": "https://doi.org/10.1103/PhysRevLett.84.2219",
        "properties": "Zhang et al. (2000): the Wiedemann-Franz law holds for the Hall components in copper, the basis of the Righi-Leduc estimate S = sigma*R_H."
      }
    ]
  },
  "Solder_Sn63Pb37.json": {
    "format": "TE_2D_material",
    "version": 1,
    "referenceTemperature": 300,
    "units": {
      "rho": "kg/m^3",
      "Cp": "J/(kg K)",
      "k": "W/(m K)",
      "sigma": "S/m",
      "alpha": "V/K",
      "beta": "1/K",
      "alphaSlope": "V/K^2",
      "hall": "m^3/C",
      "nernst": "V/(K T)",
      "righiLeduc": "1/T",
      "magnetoresistance": "1/T^2"
    },
    "category": "Alloys",
    "material": {
      "name": "Solder (Sn63Pb37)",
      "rho": 8400,
      "Cp": 191,
      "k": 50,
      "sigma": 6703690,
      "alpha": -3e-06,
      "beta": 0.004083,
      "alphaSlope": 0,
      "color": "#a2a79a",
      "hall": 0,
      "nernst": 0,
      "righiLeduc": 0,
      "magnetoresistance": 0
    },
    "notes": "Eutectic tin-lead solder. Cp is the mass-weighted mean of the Tin and Lead presets. The temperature coefficient (0.0042 1/K) is an estimate from the two metals, which stay separate phases in the eutectic. alpha = -3 uV/K is an approximate room-temperature value for tin-lead solder of unspecified composition. Density, Cp and k are held constant; alphaSlope = 0 is an assumption. Magnetic (3D): no checked Hall coefficient was found for this alloy, so hall, nernst, righiLeduc and magnetoresistance = 0 switch the effects off; they are not measured zeros. Enter measured values before using it in a magnetic field.",
    "sources": [
      {
        "url": "https://res.cloudinary.com/iwh/image/upload/q_auto,g_center/assets/1/26/MG_Chemicals_63-37_Rosin_Core_Solder_-_Technical_Data_Sheet.pdf",
        "properties": "Density, k and resistivity."
      },
      {
        "url": "https://doi.org/10.1117/12.675092",
        "properties": "Seebeck coefficient of typical tin-lead solder at room temperature (from the abstract)."
      }
    ]
  },
  "Stainless_304.json": {
    "format": "TE_2D_material",
    "version": 1,
    "referenceTemperature": 300,
    "units": {
      "rho": "kg/m^3",
      "Cp": "J/(kg K)",
      "k": "W/(m K)",
      "sigma": "S/m",
      "alpha": "V/K",
      "beta": "1/K",
      "alphaSlope": "V/K^2",
      "hall": "m^3/C",
      "nernst": "V/(K T)",
      "righiLeduc": "1/T",
      "magnetoresistance": "1/T^2"
    },
    "category": "Alloys",
    "material": {
      "name": "Stainless steel 304",
      "rho": 7920,
      "Cp": 469,
      "k": 15.3,
      "sigma": 1440000,
      "alpha": 0,
      "beta": 0.000934,
      "alphaSlope": 0,
      "color": "#9aa4ab",
      "hall": 0,
      "nernst": 0,
      "righiLeduc": 0,
      "magnetoresistance": 0
    },
    "notes": "Austenitic stainless steel AISI 304 (UNS S30400). k and Cp are the NIST fits evaluated at 300 K. Resistivity 69 uOhm cm at 20 \u00b0C with coefficient 0.00094 1/K. alpha = 0 is a placeholder: the coefficient of 304-type steel is negative, but no numerical room-temperature value was found. Enter a measured value where the steel carries current across a temperature difference. Density, Cp and k are held constant; alphaSlope = 0 is an assumption. Magnetic (3D): no checked Hall coefficient was found for this alloy, so hall, nernst, righiLeduc and magnetoresistance = 0 switch the effects off; they are not measured zeros. Enter measured values before using it in a magnetic field.",
    "sources": [
      {
        "url": "https://trc.nist.gov/cryogenics/materials/304Stainless/304Stainless_rev.htm",
        "properties": "k and Cp fits, 4-300 K."
      },
      {
        "url": "https://en.wikipedia.org/wiki/Electrical_resistivity_and_conductivity",
        "properties": "Resistivity and temperature coefficient at 20 \u00b0C."
      },
      {
        "url": "https://en.wikipedia.org/wiki/SAE_304_stainless_steel",
        "properties": "Density."
      },
      {
        "url": "https://arxiv.org/abs/2601.21672",
        "properties": "Seebeck measurements of X2CrNi18-9 from 300 to 345 K: negative sign."
      }
    ]
  },
  "Tin.json": {
    "format": "TE_2D_material",
    "version": 1,
    "referenceTemperature": 300,
    "units": {
      "rho": "kg/m^3",
      "Cp": "J/(kg K)",
      "k": "W/(m K)",
      "sigma": "S/m",
      "alpha": "V/K",
      "beta": "1/K",
      "alphaSlope": "V/K^2",
      "hall": "m^3/C",
      "nernst": "V/(K T)",
      "righiLeduc": "1/T",
      "magnetoresistance": "1/T^2"
    },
    "category": "Metals",
    "material": {
      "name": "Tin",
      "rho": 7280,
      "Cp": 228,
      "k": 66.8,
      "sigma": 7713920,
      "alpha": -1.08e-06,
      "beta": 0.00409431,
      "alphaSlope": 0,
      "color": "#cfc7b8",
      "hall": -4e-12,
      "nernst": 0,
      "righiLeduc": -3.086e-05,
      "magnetoresistance": 9.52e-10
    },
    "notes": "Approximate bulk room-temperature preset. Resistivity 12.6 uOhm cm at 20 \u00b0C with the supplier's mean 0-100 \u00b0C temperature coefficient (0.0046 1/K, referred to 0 \u00b0C), taken as a linear law and rebased to 300 K. Density, Cp and k are held constant. alpha = 4.2 uV/K against platinum (mean over 0-100 \u00b0C) plus -5.28 uV/K for platinum; alphaSlope = 0 is an assumption. Not a wide-temperature or thin-film fit. Magnetic (3D): hall is the tabulated room-temperature value. righiLeduc = sigma*hall (Wiedemann-Franz law for the Hall components). magnetoresistance = (sigma*hall)^2, a Kohler-scale order-of-magnitude upper bound. nernst = 0: negligible, of order 1e-9 V/(K T). Cp is the molar heat capacity 27.112 J/(mol K) divided by the molar mass 118.71 g/mol; the supplier sheet lists 213 J/(kg K). Compilations disagree on the small Hall coefficient (-0.02e-10 to -0.2e-10 m^3/C).",
    "sources": [
      {
        "url": "https://www.goodfellow.com/global/tin-foil-group",
        "properties": "rho, k, resistivity at 20 \u00b0C, temperature coefficient (0-100 \u00b0C) and thermal emf against platinum (0-100 \u00b0C)."
      },
      {
        "url": "https://en.wikipedia.org/wiki/Tin",
        "properties": "Molar heat capacity."
      },
      {
        "url": "https://patents.google.com/patent/US8696989B2/en",
        "properties": "Table 1: Seebeck coefficient of platinum, -5.28 uV/K, used to convert to absolute values."
      },
      {
        "url": "https://web.archive.org/web/20141221212222/http://it.stlawu.edu/~koon/HallTable.html",
        "properties": "D. W. Koon, room-temperature Hall coefficients of the elements (Hurd, 1972, column)."
      },
      {
        "url": "https://doi.org/10.1103/PhysRevLett.84.2219",
        "properties": "Zhang et al. (2000): the Wiedemann-Franz law holds for the Hall components in copper, the basis of the Righi-Leduc estimate S = sigma*R_H."
      }
    ]
  },
  "Tungsten.json": {
    "format": "TE_2D_material",
    "version": 1,
    "referenceTemperature": 300,
    "units": {
      "rho": "kg/m^3",
      "Cp": "J/(kg K)",
      "k": "W/(m K)",
      "sigma": "S/m",
      "alpha": "V/K",
      "beta": "1/K",
      "alphaSlope": "V/K^2",
      "hall": "m^3/C",
      "nernst": "V/(K T)",
      "righiLeduc": "1/T",
      "magnetoresistance": "1/T^2"
    },
    "category": "Metals",
    "material": {
      "name": "Tungsten",
      "rho": 19300,
      "Cp": 133,
      "k": 173,
      "sigma": 17979100,
      "alpha": 2.22e-06,
      "beta": 0.004252,
      "alphaSlope": 0,
      "color": "#6f7f95",
      "hall": 1.18e-10,
      "nernst": 0,
      "righiLeduc": 0.002122,
      "magnetoresistance": 4.5e-06
    },
    "notes": "Approximate bulk room-temperature preset. Resistivity 5.4 uOhm cm at 20 \u00b0C with the supplier's mean 0-100 \u00b0C temperature coefficient (0.0048 1/K, referred to 0 \u00b0C), taken as a linear law and rebased to 300 K. Density, Cp and k are held constant. alpha = 7.5 uV/K against platinum (room temperature) plus -5.28 uV/K for platinum; alphaSlope = 0 is an assumption. Not a wide-temperature or thin-film fit. Magnetic (3D): hall is the tabulated room-temperature value. righiLeduc = sigma*hall (Wiedemann-Franz law for the Hall components). magnetoresistance = (sigma*hall)^2, a Kohler-scale order-of-magnitude upper bound. nernst = 0: negligible, of order 1e-9 V/(K T).",
    "sources": [
      {
        "url": "https://www.goodfellow.com/global/tungsten-foil-group",
        "properties": "rho, Cp, k, resistivity at 20 \u00b0C, temperature coefficient (0-100 \u00b0C)."
      },
      {
        "url": "https://en.wikipedia.org/wiki/Seebeck_coefficient",
        "properties": "Room-temperature Seebeck coefficient relative to platinum."
      },
      {
        "url": "https://patents.google.com/patent/US8696989B2/en",
        "properties": "Table 1: Seebeck coefficient of platinum, -5.28 uV/K, used to convert to absolute values."
      },
      {
        "url": "https://web.archive.org/web/20141221212222/http://it.stlawu.edu/~koon/HallTable.html",
        "properties": "D. W. Koon, room-temperature Hall coefficients of the elements (Hurd, 1972, column)."
      },
      {
        "url": "https://doi.org/10.1103/PhysRevLett.84.2219",
        "properties": "Zhang et al. (2000): the Wiedemann-Franz law holds for the Hall components in copper, the basis of the Righi-Leduc estimate S = sigma*R_H."
      }
    ]
  },
  "Zinc.json": {
    "format": "TE_2D_material",
    "version": 1,
    "referenceTemperature": 300,
    "units": {
      "rho": "kg/m^3",
      "Cp": "J/(kg K)",
      "k": "W/(m K)",
      "sigma": "S/m",
      "alpha": "V/K",
      "beta": "1/K",
      "alphaSlope": "V/K^2",
      "hall": "m^3/C",
      "nernst": "V/(K T)",
      "righiLeduc": "1/T",
      "magnetoresistance": "1/T^2"
    },
    "category": "Metals",
    "material": {
      "name": "Zinc",
      "rho": 7140,
      "Cp": 388,
      "k": 116,
      "sigma": 16344700,
      "alpha": 2.32e-06,
      "beta": 0.00377436,
      "alphaSlope": 0,
      "color": "#a7b7b0",
      "hall": 3.3e-11,
      "nernst": 0,
      "righiLeduc": 0.0005394,
      "magnetoresistance": 2.91e-07
    },
    "notes": "Approximate bulk room-temperature preset. Resistivity 5.96 uOhm cm at 20 \u00b0C with the supplier's mean 0-100 \u00b0C temperature coefficient (0.0042 1/K, referred to 0 \u00b0C), taken as a linear law and rebased to 300 K. Density, Cp and k are held constant. alpha = 7.6 uV/K against platinum (mean over 0-100 \u00b0C) plus -5.28 uV/K for platinum; alphaSlope = 0 is an assumption. Not a wide-temperature or thin-film fit. Magnetic (3D): hall is the tabulated room-temperature value. righiLeduc = sigma*hall (Wiedemann-Franz law for the Hall components). magnetoresistance = (sigma*hall)^2, a Kohler-scale order-of-magnitude upper bound. nernst = 0: negligible, of order 1e-9 V/(K T).",
    "sources": [
      {
        "url": "https://www.goodfellow.com/global/zinc-foil-group",
        "properties": "rho, Cp, k, resistivity at 20 \u00b0C, temperature coefficient (0-100 \u00b0C) and thermal emf against platinum (0-100 \u00b0C)."
      },
      {
        "url": "https://patents.google.com/patent/US8696989B2/en",
        "properties": "Table 1: Seebeck coefficient of platinum, -5.28 uV/K, used to convert to absolute values."
      },
      {
        "url": "https://web.archive.org/web/20141221212222/http://it.stlawu.edu/~koon/HallTable.html",
        "properties": "D. W. Koon, room-temperature Hall coefficients of the elements (Hurd, 1972, column)."
      },
      {
        "url": "https://doi.org/10.1103/PhysRevLett.84.2219",
        "properties": "Zhang et al. (2000): the Wiedemann-Franz law holds for the Hall components in copper, the basis of the Righi-Leduc estimate S = sigma*R_H."
      }
    ]
  }
};
