import demoManifest from '../solutions/demo-intake/manifest.json';
import { render as renderDemo } from '../solutions/demo-intake/page.js';
import songManifest from '../solutions/song-creator/manifest.json';
import { render as renderSong } from '../solutions/song-creator/page.js';
import transposeManifest from '../solutions/image-transpose/manifest.json';
import { render as renderTranspose } from '../solutions/image-transpose/page.js';
import clinicManifest from '../solutions/whatsapp-clinic/manifest.json';
import { render as renderClinic } from '../solutions/whatsapp-clinic/page.js';
import flowManifest from '../solutions/flow-studio/manifest.json';
import { render as renderFlow } from '../solutions/flow-studio/page.js';
import reelCheckManifest from '../solutions/reel-check/manifest.json';
import { render as renderReelCheck } from '../solutions/reel-check/page.js';

/** Client-visible solutions. After copying `_starter`, import it here and add to this list. */
export const solutions = [
  { ...reelCheckManifest, render: renderReelCheck },
  { ...songManifest, render: renderSong },
  { ...flowManifest, render: renderFlow },
  { ...transposeManifest, render: renderTranspose },
  { ...demoManifest, render: renderDemo },
  { ...clinicManifest, render: renderClinic },
];
