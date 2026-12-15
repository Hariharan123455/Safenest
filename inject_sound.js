const fs = require('fs');
const path = require('path');

const indexFile = path.join(__dirname, 'src/app/index.js');
let indexContent = fs.readFileSync(indexFile, 'utf8');

if (!indexContent.includes("import { Audio } from 'expo-av';")) {
  indexContent = indexContent.replace(
    /import \{ supabase \} from '@\/utils\/supabase';/,
    `import { supabase } from '@/utils/supabase';\nimport { Audio } from 'expo-av';`
  );
}

const playAlarmCode = `
              const playSOSAlarm = async () => {
                try {
                  const { sound } = await Audio.Sound.createAsync(
                    require('../../assets/sos-alarm.wav')
                  );
                  await sound.playAsync();
                  setTimeout(async () => {
                    await sound.stopAsync();
                    await sound.unloadAsync();
                  }, 5000);
                } catch (e) {
                  console.log('Error playing sound:', e);
                }
              };
              playSOSAlarm();
`;

indexContent = indexContent.replace(
  /Alert\.alert\("SOS Triggered", "Emergency services have been notified. Keep your phone unlocked. A security agent is calling you now."\);/,
  `Alert.alert("SOS Triggered", "Emergency services have been notified. Keep your phone unlocked. A security agent is calling you now.");\n${playAlarmCode}`
);

fs.writeFileSync(indexFile, indexContent);
console.log('Injected SOS sound logic.');
