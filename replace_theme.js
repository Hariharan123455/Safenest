const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, 'src/app/index.js');
let content = fs.readFileSync(filePath, 'utf8');

// Replace Colors.light. with theme.
content = content.replace(/Colors\.light\./g, 'theme.');

// Insert const theme inside HomeDashboard
const functionSig = 'export default function HomeDashboard() {';
const replacement = `export default function HomeDashboard() {
  const router = useRouter();
  const params = useLocalSearchParams();
  const [role, setRole] = useState(params.forceRole || 'customer'); // customer, worker, admin
  const [session, setSession] = useState(null);
  const [isDarkMode, setIsDarkMode] = useState(false);
  const theme = Colors[isDarkMode ? 'dark' : 'light'];`;

// We need to replace the top of the function to inject `theme` variable
// Since we already modified it, it looks like:
/*
export default function HomeDashboard() {
  const router = useRouter();
  const params = useLocalSearchParams();
  const [role, setRole] = useState(params.forceRole || 'customer'); // customer, worker, admin
  const [session, setSession] = useState(null);
  const [isDarkMode, setIsDarkMode] = useState(false);
*/

content = content.replace(
  /export default function HomeDashboard\(\) \{([\s\S]*?)const \[isDarkMode, setIsDarkMode\] = useState\(false\);/,
  `export default function HomeDashboard() {$1const [isDarkMode, setIsDarkMode] = useState(false);\n  const theme = Colors[isDarkMode ? 'dark' : 'light'];`
);

// We should also add a Theme Toggle button in the header.
// Search for: <View style={styles.headerActions}>
content = content.replace(
  '<View style={styles.headerActions}>',
  `<View style={styles.headerActions}>
          <TouchableOpacity onPress={() => setIsDarkMode(!isDarkMode)} style={styles.headerIconBtn}>
            <Ionicons name={isDarkMode ? "sunny-outline" : "moon-outline"} size={22} color={theme.text} />
          </TouchableOpacity>`
);

// We need to update styles container to use theme background
content = content.replace(
  /<SafeAreaView style=\{styles\.container\} edges=\{\['top', 'left', 'right'\]\}>/,
  `<SafeAreaView style={[styles.container, { backgroundColor: theme.background }]} edges={['top', 'left', 'right']}>`
);

fs.writeFileSync(filePath, content);
console.log('Updated theme in index.js');
