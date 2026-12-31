// Merender video README dua bahasa: MP4 1080p dan WebP animasi (docs/fungu/motion-marketing.md).
import {execSync} from 'node:child_process';
import {mkdirSync, writeFileSync} from 'node:fs';

const media = '../../docs/fungu/media';
const run = (command) => execSync(command, {stdio: 'inherit'});

// Putaran WebP dimulai di detik 1,5 (logo sudah mendarat), supaya README tidak menampilkan bingkai kosong.
const loop =
  '[0:v]split[a][b];[a]trim=start=1.5,setpts=PTS-STARTPTS[x];[b]trim=end=1.5,setpts=PTS-STARTPTS[y];' +
  '[x][y]concat=n=2,fps=15,scale=960:-1:flags=lanczos';

mkdirSync(media, {recursive: true});
mkdirSync('out', {recursive: true});
for (const lang of ['id', 'en']) {
  // Lewat berkas, karena tanda kutip JSON di baris perintah berbeda antara cmd dan sh.
  writeFileSync(`out/${lang}.json`, JSON.stringify({lang}));
  run(`npx remotion render FunguShowcase ${media}/fungu-${lang}.mp4 --props=out/${lang}.json --crf=27 --x264-preset=slow`);
  run(
    `ffmpeg -v error -y -i ${media}/fungu-${lang}.mp4 -filter_complex "${loop}" -c:v libwebp_anim -q:v 62 -compression_level 5 -loop 0 -an ${media}/fungu-${lang}.webp`,
  );
}
