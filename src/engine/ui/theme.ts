// The interface's look in one place. A game restyles its UI here (and with art in public/assets/ui/:
// any file listed in UI_ART that exists replaces the drawn version).
import { UI } from '../config';

export const theme = {
  font: 'Georgia, "Times New Roman", serif',
  uiFont: 'system-ui, sans-serif',
  panel: 0x1d1a2b,
  panelAlpha: 0.92,
  rim: 0xc9a75a,
  rimHot: 0xffd76a,
  text: '#f4ecd8',
  textDim: '#b9ae95',
  stroke: '#000000',
  speechPx: 44 * UI,
  labelPx: 38 * UI,
  buttonPx: 34 * UI,
  icon: 120 * UI,
};

// Optional painted UI. Missing ones are drawn in code.
export const UI_ART = {
  bag: 'ui/bag.png',
  settings: 'ui/settings.png',
  hint: 'ui/hint.png',
  look: 'ui/verb-look.png',
  use: 'ui/verb-use.png',
  talk: 'ui/verb-talk.png',
};
