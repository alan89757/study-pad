import { createWriteStream } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

const url = 'https://mirrors.cloud.tencent.com/gradle/gradle-9.4.1-bin.zip';
await mkdir('tmp', { recursive: true });
const response = await fetch(url, { redirect: 'follow' });
if (!response.ok || !response.body) throw new Error(`download failed: ${response.status}`);
await pipeline(Readable.fromWeb(response.body), createWriteStream('tmp/gradle-9.4.1-bin.zip'));
console.log('downloaded', url);
