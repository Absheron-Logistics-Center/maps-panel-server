// ELK (Eclipse Layout Kernel) for the browser: elkjs 0.12.2, lib/elk.bundled.js, unchanged.
// https://github.com/kieler/elkjs (EPL-2.0, see LICENSE.md next to this file).
// The bundle is a UMD file: loaded as a plain script it sets window.ELK. Loaded only when a
// layout runs (dynamic import from components/ai/elkLayout.js).
import './elk.bundled.js';

const ELK = globalThis.ELK || (typeof window !== 'undefined' ? window.ELK : undefined);
export default ELK;
