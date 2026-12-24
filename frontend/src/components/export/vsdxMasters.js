// vsdxMasters.js: the Visio master shapes the export uses (1.8.41).
//
// Every box in the exported file is an instance of a master with a Visio flowchart name (Process,
// Decision, Data, Document, Terminator, Off-page reference ...), so in Visio it is a real shape:
// its outline is written with Visio formulas (Width / Height), it keeps its form when resized, and
// it has a connection point in the middle of each side for glued connectors. Arrows are instances
// of "Dynamic connector".
//
// Formulas are evaluated here as well, so every row also carries its value (V): readers that do
// not calculate formulas (LibreOffice) draw the same thing.

/** Rows of one geometry section. t: M move, L line, A arc (bulge), E ellipse. */
const R = (t, x, y, a) => ({ t, x, y, a });

const RECT = [R('M', '0', 'Height'), R('L', 'Width', 'Height'), R('L', 'Width', '0'), R('L', '0', '0'), R('L', '0', 'Height')];
const poly = (pts) => [...pts.map(([x, y], i) => R(i ? 'L' : 'M', x, y)), R('L', pts[0][0], pts[0][1])];

// key = the app's shape name; nameU = Visio's flowchart name; sections = [{ rows, noFill }]
export const MASTERS = [
  { key: 'rect', nameU: 'Process', sections: [{ rows: RECT }] },
  { key: 'pill', nameU: 'Terminator', sections: [{ rows: [
    R('M', 'MIN(Width,Height)*0.5', 'Height'), R('L', 'Width-MIN(Width,Height)*0.5', 'Height'),
    R('A', 'Width-MIN(Width,Height)*0.5', '0', '-MIN(Width,Height)*0.5'),
    R('L', 'MIN(Width,Height)*0.5', '0'), R('A', 'MIN(Width,Height)*0.5', 'Height', '-MIN(Width,Height)*0.5')
  ] }] },
  { key: 'diamond', nameU: 'Decision', sections: [{ rows: poly([['Width*0.5', 'Height'], ['Width', 'Height*0.5'], ['Width*0.5', '0'], ['0', 'Height*0.5']]) }] },
  { key: 'parallelogram', nameU: 'Data', sections: [{ rows: poly([['Width*0.18', 'Height'], ['Width', 'Height'], ['Width*0.82', '0'], ['0', '0']]) }] },
  { key: 'subprocess', nameU: 'Predefined process', sections: [
    { rows: RECT },
    { rows: [R('M', 'MIN(Width*0.07,0.104)', 'Height'), R('L', 'MIN(Width*0.07,0.104)', '0')], noFill: true },
    { rows: [R('M', 'Width-MIN(Width*0.07,0.104)', 'Height'), R('L', 'Width-MIN(Width*0.07,0.104)', '0')], noFill: true }
  ] },
  { key: 'manualinput', nameU: 'Manual input', sections: [{ rows: poly([['0', 'Height*0.78'], ['Width', 'Height'], ['Width', '0'], ['0', '0']]) }] },
  { key: 'document', nameU: 'Document', sections: [{ rows: [
    R('M', '0', 'Height'), R('L', 'Width', 'Height'), R('L', 'Width', 'Height*0.14'),
    R('A', 'Width*0.5', 'Height*0.14', '-Height*0.08'), R('A', '0', 'Height*0.14', 'Height*0.08'), R('L', '0', 'Height')
  ] }] },
  { key: 'preparation', nameU: 'Preparation', sections: [{ rows: poly([['Width*0.16', 'Height'], ['Width*0.84', 'Height'], ['Width', 'Height*0.5'], ['Width*0.84', '0'], ['Width*0.16', '0'], ['0', 'Height*0.5']]) }] },
  { key: 'delay', nameU: 'Delay', sections: [{ rows: [
    R('M', '0', 'Height'), R('L', 'Width-MIN(Width,Height)*0.5', 'Height'),
    R('A', 'Width-MIN(Width,Height)*0.5', '0', '-MIN(Width,Height)*0.5'), R('L', '0', '0'), R('L', '0', 'Height')
  ] }] },
  { key: 'trapezoid', nameU: 'Trapezoid', sections: [{ rows: poly([['Width*0.2', 'Height'], ['Width*0.8', 'Height'], ['Width', '0'], ['0', '0']]) }] },
  { key: 'triangledown', nameU: 'Merge', sections: [{ rows: poly([['0', 'Height'], ['Width', 'Height'], ['Width*0.5', '0']]) }] },
  { key: 'circle', nameU: 'On-page reference', sections: [{ rows: [
    { t: 'E', x: 'Width*0.5', y: 'Height*0.5', a: 'Width*0.5+MIN(Width,Height)*0.5', b: 'Height*0.5', c: 'Width*0.5', d: 'Height*0.5+MIN(Width,Height)*0.5' }
  ] }] },
  { key: 'offpage', nameU: 'Off-page reference', sections: [{ rows: poly([['0', 'Height'], ['Width', 'Height'], ['Width', 'Height*0.38'], ['Width*0.5', '0'], ['0', 'Height*0.38']]) }] },
  { key: 'database', nameU: 'Database', sections: [
    { rows: [
      R('M', '0', 'Height-MIN(Height*0.14,0.146)'), R('L', '0', 'MIN(Height*0.14,0.146)'),
      R('A', 'Width', 'MIN(Height*0.14,0.146)', 'MIN(Height*0.14,0.146)'),
      R('L', 'Width', 'Height-MIN(Height*0.14,0.146)'),
      R('A', '0', 'Height-MIN(Height*0.14,0.146)', 'MIN(Height*0.14,0.146)')
    ] },
    { rows: [R('M', '0', 'Height-MIN(Height*0.14,0.146)'), R('A', 'Width', 'Height-MIN(Height*0.14,0.146)', 'MIN(Height*0.14,0.146)')], noFill: true }
  ] },
  { key: 'documents', nameU: 'Multiple documents', sections: [
    { rows: [
      R('M', '0', 'Height-MIN(Width*0.04,Height*0.08,0.083)*2'), R('L', 'Width-MIN(Width*0.04,Height*0.08,0.083)*2', 'Height-MIN(Width*0.04,Height*0.08,0.083)*2'),
      R('L', 'Width-MIN(Width*0.04,Height*0.08,0.083)*2', 'Height*0.12'),
      R('A', '(Width-MIN(Width*0.04,Height*0.08,0.083)*2)*0.5', 'Height*0.12', '-Height*0.07'), R('A', '0', 'Height*0.12', 'Height*0.07'),
      R('L', '0', 'Height-MIN(Width*0.04,Height*0.08,0.083)*2')
    ] },
    { rows: [
      R('M', 'MIN(Width*0.04,Height*0.08,0.083)', 'Height-MIN(Width*0.04,Height*0.08,0.083)*2'), R('L', 'MIN(Width*0.04,Height*0.08,0.083)', 'Height-MIN(Width*0.04,Height*0.08,0.083)'),
      R('L', 'Width-MIN(Width*0.04,Height*0.08,0.083)', 'Height-MIN(Width*0.04,Height*0.08,0.083)'), R('L', 'Width-MIN(Width*0.04,Height*0.08,0.083)', 'Height*0.2'),
      R('L', 'Width-MIN(Width*0.04,Height*0.08,0.083)*2', 'Height*0.2')
    ], noFill: true },
    { rows: [
      R('M', 'MIN(Width*0.04,Height*0.08,0.083)*2', 'Height-MIN(Width*0.04,Height*0.08,0.083)'), R('L', 'MIN(Width*0.04,Height*0.08,0.083)*2', 'Height'),
      R('L', 'Width', 'Height'), R('L', 'Width', 'Height*0.28'), R('L', 'Width-MIN(Width*0.04,Height*0.08,0.083)', 'Height*0.28')
    ], noFill: true }
  ] },
  { key: 'display', nameU: 'Display', sections: [{ rows: [
    R('M', 'Width*0.16', 'Height'), R('L', 'Width-MIN(Height*0.5,Width*0.18)', 'Height'),
    R('A', 'Width-MIN(Height*0.5,Width*0.18)', '0', '-MIN(Height*0.5,Width*0.18)'),
    R('L', 'Width*0.16', '0'), R('L', '0', 'Height*0.5'), R('L', 'Width*0.16', 'Height')
  ] }] },
  { key: 'looplimit', nameU: 'Loop limit', sections: [{ rows: poly([['Width*0.14', 'Height'], ['Width*0.86', 'Height'], ['Width', 'Height*0.74'], ['Width', '0'], ['0', '0'], ['0', 'Height*0.74']]) }] },
  { key: 'annotation', nameU: 'Annotation', sections: [{ rows: [
    R('M', 'MIN(Width*0.12,0.146)', 'Height'), R('L', '0', 'Height'), R('L', '0', '0'), R('L', 'MIN(Width*0.12,0.146)', '0')
  ], noFill: true }] },
  { key: 'extract', nameU: 'Extract', sections: [{ rows: poly([['Width*0.5', 'Height'], ['Width', '0'], ['0', '0']]) }] },
  { key: 'roundright', nameU: 'Stored data', sections: [{ rows: [
    R('M', 'Width*0.14', 'Height'), R('L', 'Width', 'Height'), R('A', 'Width', '0', 'Width*0.075'),
    R('L', 'Width*0.14', '0'), R('A', 'Width*0.14', 'Height', '-Width*0.12')
  ] }] },
  // 2.2.9
  { key: 'card', nameU: 'Card', sections: [{ rows: poly([['0', '0'], ['Width', '0'], ['Width', 'Height'], ['Width*0.2', 'Height'], ['0', 'Height*0.76']]) }] },
  { key: 'papertape', nameU: 'Paper tape', sections: [{ rows: [
    R('M', '0', 'Height*0.1'), R('A', 'Width*0.5', 'Height*0.1', 'Height*0.08'), R('A', 'Width', 'Height*0.1', '-Height*0.08'),
    R('L', 'Width', 'Height*0.9'), R('A', 'Width*0.5', 'Height*0.9', 'Height*0.08'), R('A', '0', 'Height*0.9', '-Height*0.08'), R('L', '0', 'Height*0.1')
  ] }] },
  { key: 'directdata', nameU: 'Direct data', sections: [
    { rows: [
      R('M', 'Width*0.1', 'Height'), R('L', 'Width*0.9', 'Height'), R('A', 'Width*0.9', '0', '-Width*0.1'),
      R('L', 'Width*0.1', '0'), R('A', 'Width*0.1', 'Height', '-Width*0.1')
    ] },
    { rows: [R('M', 'Width*0.9', 'Height'), R('A', 'Width*0.9', '0', 'Width*0.1')], noFill: true }
  ] },
  { key: 'processes', nameU: 'Multiple process', sections: [
    { rows: poly([['Width*0.12', 'Height'], ['Width', 'Height'], ['Width', 'Height*0.16'], ['Width*0.12', 'Height*0.16']]) },
    { rows: poly([['Width*0.06', 'Height*0.92'], ['Width*0.94', 'Height*0.92'], ['Width*0.94', 'Height*0.08'], ['Width*0.06', 'Height*0.08']]) },
    { rows: poly([['0', 'Height*0.84'], ['Width*0.88', 'Height*0.84'], ['Width*0.88', '0'], ['0', '0']]) }
  ] },
  { key: 'msgto', nameU: 'Message to user', sections: [{ rows: poly([['Width*0.2', 'Height'], ['Width', 'Height'], ['Width', '0'], ['Width*0.2', '0'], ['0', 'Height*0.5']]) }] },
  { key: 'msgfrom', nameU: 'Message from user', sections: [{ rows: poly([['0', 'Height'], ['Width', 'Height'], ['Width', '0'], ['0', '0'], ['Width*0.16', 'Height*0.5']]) }] },
  { key: 'storage', nameU: 'Internal storage', sections: [
    { rows: RECT },
    { rows: [R('M', 'MIN(Width*0.1,0.125)', 'Height'), R('L', 'MIN(Width*0.1,0.125)', '0')], noFill: true },
    { rows: [R('M', '0', 'Height-MIN(Height*0.2,0.125)'), R('L', 'Width', 'Height-MIN(Height*0.2,0.125)')], noFill: true }
  ] }
];

export const CONNECTOR = { nameU: 'Dynamic connector' };

/** The master for an app shape (unknown shapes are Process). */
export function masterFor(key) {
  const m = MASTERS.find(x => x.key === key) || MASTERS[0];
  return m.alias ? MASTERS.find(x => x.key === m.alias) : m;
}

/** A formula's value for this size (the formulas above use Width, Height, MIN and arithmetic only). */
export function evalF(f, W, H) {
  const js = String(f).replace(/Width/g, `(${W})`).replace(/Height/g, `(${H})`).replace(/MIN\(/g, 'Math.min(');
  if (!/^[\d\s+\-*/().,Mathmin]*$/.test(js)) return 0;
  // eslint-disable-next-line no-new-func
  try { return Function(`"use strict";return (${js});`)(); } catch { return 0; }
}
