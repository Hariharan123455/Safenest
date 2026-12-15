const fs = require('fs');
const path = require('path');

// Generate a 2-second two-tone siren WAV file
const sampleRate = 16000;
const duration = 2; // seconds
const numSamples = sampleRate * duration;
const buffer = Buffer.alloc(44 + numSamples * 2);

// WAV header
buffer.write('RIFF', 0);
buffer.writeUInt32LE(36 + numSamples * 2, 4);
buffer.write('WAVE', 8);
buffer.write('fmt ', 12);
buffer.writeUInt32LE(16, 16); // Subchunk1Size
buffer.writeUInt16LE(1, 20); // AudioFormat (PCM)
buffer.writeUInt16LE(1, 22); // NumChannels
buffer.writeUInt32LE(sampleRate, 24);
buffer.writeUInt32LE(sampleRate * 2, 28); // ByteRate
buffer.writeUInt16LE(2, 32); // BlockAlign
buffer.writeUInt16LE(16, 34); // BitsPerSample
buffer.write('data', 36);
buffer.writeUInt32LE(numSamples * 2, 40);

// Generate two-tone siren (Hi-Lo siren)
for (let i = 0; i < numSamples; i++) {
  const t = i / sampleRate;
  // Alternate between 800Hz and 1000Hz every 0.25 seconds
  const freq = (t % 0.5 < 0.25) ? 800 : 1000; 
  const sample = Math.sin(2 * Math.PI * freq * t) * 32767;
  buffer.writeInt16LE(Math.floor(sample), 44 + i * 2);
}

fs.writeFileSync(path.join(__dirname, 'assets/sos-alarm.wav'), buffer);
console.log('Siren WAV generated successfully.');
