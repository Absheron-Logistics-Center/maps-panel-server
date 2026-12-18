// fontFaces.js: the SF fonts the app ships: the developer's own original font files, unchanged
// (his decision; nothing cut or converted). The browser downloads only the weights a page uses
// and keeps them in its cache.
// The same @font-face rules go into the page (installFonts, from main.jsx) and into the
// Çap et print page (fontFaceCss), so print lays out with exactly the editor's fonts.
//
//   "MP SF Text"     SF Pro Text      titles and all normal text (100-900, italics)
//   "MP SF Display"  SF Pro Display   large headings (400, 500, 700; italics)
//   "MP SF Rounded"  SF Compact Rounded Medium   numbers (one weight: used as it is, never faked bold)
//   "MP SF Mono"     SF Mono Medium   the statistics under (i) on the four section pages
import tUltralight from './SF-Pro-Text-Ultralight.otf';
import tUltralightItalic from './SF-Pro-Text-UltralightItalic.otf';
import tThin from './SF-Pro-Text-Thin.otf';
import tThinItalic from './SF-Pro-Text-ThinItalic.otf';
import tLight from './SF-Pro-Text-Light.otf';
import tLightItalic from './SF-Pro-Text-LightItalic.otf';
import tRegular from './SF-Pro-Text-Regular.otf';
import tRegularItalic from './SF-Pro-Text-RegularItalic.otf';
import tMedium from './SF-Pro-Text-Medium.otf';
import tMediumItalic from './SF-Pro-Text-MediumItalic.otf';
import tSemibold from './SF-Pro-Text-Semibold.otf';
import tSemiboldItalic from './SF-Pro-Text-SemiboldItalic.otf';
import tBold from './SF-Pro-Text-Bold.otf';
import tBoldItalic from './SF-Pro-Text-BoldItalic.otf';
import tHeavy from './SF-Pro-Text-Heavy.otf';
import tHeavyItalic from './SF-Pro-Text-HeavyItalic.otf';
import tBlack from './SF-Pro-Text-Black.otf';
import tBlackItalic from './SF-Pro-Text-BlackItalic.otf';
import dregular from './sfprodisplayregular.otf';
import dmedium from './sfprodisplaymedium.otf';
import dbold from './sfprodisplaybold.otf';
import dultralightitalic from './sfprodisplayultralightitalic.otf';
import dthinitalic from './sfprodisplaythinitalic.otf';
import dlightitalic from './sfprodisplaylightitalic.otf';
import dsemibolditalic from './sfprodisplaysemibolditalic.otf';
import dheavyitalic from './sfprodisplayheavyitalic.otf';
import dblackitalic from './sfprodisplayblackitalic.otf';
import rounded500 from './SF-Compact-Rounded-Medium.ttf';
import mono500 from './SF-Mono-Medium.otf';

const abs = u => { try { return new URL(u, document.baseURI).href; } catch { return u; } };

const FACES = [
  ['MP SF Text', tUltralight, '100', 'normal', 'opentype'],
  ['MP SF Text', tUltralightItalic, '100', 'italic', 'opentype'],
  ['MP SF Text', tThin, '200', 'normal', 'opentype'],
  ['MP SF Text', tThinItalic, '200', 'italic', 'opentype'],
  ['MP SF Text', tLight, '300', 'normal', 'opentype'],
  ['MP SF Text', tLightItalic, '300', 'italic', 'opentype'],
  ['MP SF Text', tRegular, '400', 'normal', 'opentype'],
  ['MP SF Text', tRegularItalic, '400', 'italic', 'opentype'],
  ['MP SF Text', tMedium, '500', 'normal', 'opentype'],
  ['MP SF Text', tMediumItalic, '500', 'italic', 'opentype'],
  ['MP SF Text', tSemibold, '600', 'normal', 'opentype'],
  ['MP SF Text', tSemiboldItalic, '600', 'italic', 'opentype'],
  ['MP SF Text', tBold, '700', 'normal', 'opentype'],
  ['MP SF Text', tBoldItalic, '700', 'italic', 'opentype'],
  ['MP SF Text', tHeavy, '800', 'normal', 'opentype'],
  ['MP SF Text', tHeavyItalic, '800', 'italic', 'opentype'],
  ['MP SF Text', tBlack, '900', 'normal', 'opentype'],
  ['MP SF Text', tBlackItalic, '900', 'italic', 'opentype'],
  ['MP SF Display', dregular, '400', 'normal', 'opentype'],
  ['MP SF Display', dmedium, '500', 'normal', 'opentype'],
  ['MP SF Display', dbold, '700', 'normal', 'opentype'],
  ['MP SF Display', dultralightitalic, '100', 'italic', 'opentype'],
  ['MP SF Display', dthinitalic, '200', 'italic', 'opentype'],
  ['MP SF Display', dlightitalic, '300', 'italic', 'opentype'],
  ['MP SF Display', dsemibolditalic, '600', 'italic', 'opentype'],
  ['MP SF Display', dheavyitalic, '800', 'italic', 'opentype'],
  ['MP SF Display', dblackitalic, '900', 'italic', 'opentype'],
  // one file for every weight: numbers keep the font's own Medium shapes
  ['MP SF Rounded', rounded500, '100 900', 'normal', 'truetype'],
  // the hub statistics (HubStats): one weight, used as it is
  ['MP SF Mono', mono500, '100 900', 'normal', 'opentype']
];

export function fontFaceCss() {
  return FACES.map(([family, url, weight, style, format]) =>
    `@font-face{font-family:"${family}";src:url("${abs(url)}") format("${format}");font-weight:${weight};font-style:${style};font-display:swap;}`
  ).join('\n');
}

/** Put the @font-face rules into this page once. */
export function installFonts() {
  if (typeof document === 'undefined' || document.getElementById('mp-sf-fonts')) return;
  const st = document.createElement('style');
  st.id = 'mp-sf-fonts';
  st.textContent = fontFaceCss();
  document.head.appendChild(st);
}
