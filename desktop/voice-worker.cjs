// Processo que só gera a voz. Separado para não travar o app e para devolver a memória ao ser encerrado.
const fs = require('node:fs');
const path = require('node:path');
const sherpa = require('sherpa-onnx-node');

const ALEX = 43;
const dir = process.argv[2], at = (f) => path.join(dir, f);
let tts = null;

process.parentPort.on('message', ({ data: { id, text, file } }) => {
  try {
    tts ??= new sherpa.OfflineTts({
      model: { kokoro: { model: at('model.onnx'), voices: at('voices.bin'), tokens: at('tokens.txt'), dataDir: at('espeak-ng-data'), lang: 'pt-br' }, numThreads: 2, provider: 'cpu' },
      maxNumSentences: 1
    });
    // no Electron o áudio precisa ser copiado para a memória do próprio processo
    const a = tts.generate({ text, sid: ALEX, speed: 1.05, enableExternalBuffer: false });
    if (!a.samples.length) throw new Error('sem áudio');
    const tmp = `${file}.tmp`;
    fs.writeFileSync(tmp, wav(a.samples, a.sampleRate));
    fs.renameSync(tmp, file); // ninguém toca um arquivo pela metade
    process.parentPort.postMessage({ id, ok: true });
  } catch (e) {
    console.error('voz', e);
    process.parentPort.postMessage({ id, ok: false });
  }
});

function wav(samples, rate) {
  const b = Buffer.alloc(44 + samples.length * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + samples.length * 2, 4); b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34);
  b.write('data', 36); b.writeUInt32LE(samples.length * 2, 40);
  for (let i = 0; i < samples.length; i++) b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767), 44 + i * 2);
  return b;
}
