import {loadFont} from '@remotion/fonts';
import {staticFile} from 'remotion';

/**
 * Font dimuat dari berkas lokal (OFL, subset latin) supaya render
 * deterministik dan tidak bergantung jaringan.
 */
loadFont({
  family: 'Inter',
  url: staticFile('fonts/Inter-Variable.woff2'),
  weight: '300 700',
  format: 'woff2',
});

loadFont({
  family: 'Sora',
  url: staticFile('fonts/Sora-Variable.woff2'),
  weight: '400 700',
  format: 'woff2',
});

loadFont({
  family: 'Fredoka',
  url: staticFile('fonts/Fredoka-Variable.woff2'),
  weight: '300 700',
  format: 'woff2',
});
