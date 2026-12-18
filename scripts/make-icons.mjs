import sharp from 'sharp';
import { mkdir } from 'node:fs/promises';

const outDir = 'assets';
await mkdir(outDir, { recursive: true });

const star = (cx, cy, outer, inner) => {
  const points = [];
  for (let i = 0; i < 10; i += 1) {
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const radius = i % 2 === 0 ? outer : inner;
    points.push(`${(cx + Math.cos(angle) * radius).toFixed(1)},${(cy + Math.sin(angle) * radius).toFixed(1)}`);
  }
  return points.join(' ');
};

function logoMark(book = '#FFF8EC', starColor = '#F3B44B', line = '#2F7D5A') {
  return `
    <g>
      <path d="M280 552 C374 516 456 536 504 584 L504 742 C450 688 370 672 280 708 Z" fill="${book}"/>
      <path d="M744 552 C650 516 568 536 520 584 L520 742 C574 688 654 672 744 708 Z" fill="${book}"/>
      <path d="M512 576 L512 748" stroke="${line}" stroke-width="16" stroke-linecap="round"/>
      <path d="M330 600 C384 575 445 584 489 614" fill="none" stroke="${line}" stroke-width="12" stroke-linecap="round" opacity="0.55"/>
      <path d="M694 600 C640 575 579 584 535 614" fill="none" stroke="${line}" stroke-width="12" stroke-linecap="round" opacity="0.55"/>
      <path d="M350 650 C398 628 446 636 485 662" fill="none" stroke="${line}" stroke-width="12" stroke-linecap="round" opacity="0.55"/>
      <path d="M674 650 C626 628 578 636 539 662" fill="none" stroke="${line}" stroke-width="12" stroke-linecap="round" opacity="0.55"/>
      <polygon points="${star(512, 360, 72, 32)}" fill="${starColor}"/>
    </g>`;
}

function iconSvg({ background, circle = true, scale = 1, mark = logoMark() }) {
  const inner = `<g transform="translate(512 512) scale(${scale}) translate(-512 -512)">
    ${circle ? '<circle cx="512" cy="512" r="352" fill="#FFF8EC"/>' : ''}
    ${mark}
  </g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
    ${background ? `<rect width="1024" height="1024" fill="${background}"/>` : ''}
    ${inner}
  </svg>`;
}

const icon = iconSvg({ background: '#2F7D5A' });
await sharp(Buffer.from(icon)).resize(1024, 1024).png().toFile(`${outDir}/icon.png`);

const splash = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 1024 1024">
  <rect x="40" y="40" width="944" height="944" rx="220" fill="#2F7D5A"/>
  <g transform="translate(512 512) scale(0.94) translate(-512 -512)">
    <circle cx="512" cy="512" r="352" fill="#FFF8EC"/>
    ${logoMark()}
  </g>
</svg>`;
await sharp(Buffer.from(splash)).resize(512, 512).png().toFile(`${outDir}/splash-icon.png`);

const adaptive = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
  <g transform="translate(512 512) scale(0.78) translate(-512 -512)">
    <circle cx="512" cy="512" r="380" fill="#2F7D5A"/>
    <circle cx="512" cy="512" r="300" fill="#FFF8EC"/>
    ${logoMark()}
  </g>
</svg>`;
await sharp(Buffer.from(adaptive)).resize(1024, 1024).png().toFile(`${outDir}/android-icon-foreground.png`);

const bg = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024"><rect width="1024" height="1024" fill="#FFF1D6"/></svg>`;
await sharp(Buffer.from(bg)).resize(1024, 1024).png().toFile(`${outDir}/android-icon-background.png`);

const mono = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
  <g transform="translate(512 512) scale(0.78) translate(-512 -512)">
    <circle cx="512" cy="512" r="300" fill="#FFFFFF"/>
    ${logoMark('#2F7D5A', '#2F7D5A', '#FFF8EC')}
  </g>
</svg>`;
await sharp(Buffer.from(mono)).resize(1024, 1024).png().toFile(`${outDir}/android-icon-monochrome.png`);

await sharp(Buffer.from(icon)).resize(64, 64).png().toFile(`${outDir}/favicon.png`);
console.log('icons written');
