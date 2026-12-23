import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import './styles.css';
import './feel/feel.css';
import feel from './feel/feel.js';
import { startG2Engine } from './g2/g2Engine.js';
import { installFonts } from './fonts/fontFaces.js';
import './theme/theme-dark.css';
import { installDragAutoScroll } from './lib/dragAutoScroll.js';
import { installTheme } from './theme/theme.js';

// light / auto / dark look (theme/theme.js)
installTheme();
installDragAutoScroll();   // 2.3: dragging near the top / bottom edge scrolls
// sounds, haptics and motion for the whole app
feel.install();
// the SF fonts shipped with the app (fonts/fontFaces.js)
installFonts();
// every rounded corner is drawn as a real G2 corner (Figma 60% smoothing), see g2/g2Engine.js
startG2Engine();

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
