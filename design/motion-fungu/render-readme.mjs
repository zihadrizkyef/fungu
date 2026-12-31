// Merender video README dua bahasa: MP4 dan AVIF animasi, keduanya 1080p (docs/fungu/motion-marketing.md).
import {execSync} from 'node:child_process';
import {mkdirSync, writeFileSync} from 'node:fs';

const media = '../../docs/fungu/media';
const run = (command) => execSync(command, {stdio: 'inherit'});

// Putaran AVIF dimulai di detik 1,5 (logo sudah mendarat), supaya README tidak menampilkan bingkai kosong.
const loop =
  '[0:v]split[a][b];[a]trim=start=1.5,setpts=PTS-STARTPTS[x];[b]trim=end=1.5,setpts=PTS-STARTPTS[y];' +
  '[x][y]concat=n=2';

mkdirSync(media, {recursive: true});
mkdirSync('out', {recursive: true});
for (const lang of ['id', 'en']) {
  // Lewat berkas, karena tanda kutip JSON di baris perintah berbeda antara cmd dan sh.
  writeFileSync(`out/${lang}.json`, JSON.stringify({lang}));
  // Satu master nyaris tanpa kompresi, supaya AVIF tidak dikompres dua kali.
  run(`npx remotion render FunguShowcase out/master-${lang}.mp4 --props=out/${lang}.json --crf=10`);
  run(
    `ffmpeg -v error -y -i out/master-${lang}.mp4 -c:v libx264 -crf 25 -preset slow -pix_fmt yuv420p -movflags +faststart -an ${media}/fungu-${lang}.mp4`,
  );
  run(
    `ffmpeg -v error -y -i out/master-${lang}.mp4 -filter_complex "${loop}" -c:v libaom-av1 -crf 30 -b:v 0 -cpu-used 6 -row-mt 1 -tiles 2x2 -pix_fmt yuv420p -loop 0 -an ${media}/fungu-${lang}.avif`,
  );
}
