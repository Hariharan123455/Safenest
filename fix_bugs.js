const fs = require('fs');
const path = require('path');

const indexFile = path.join(__dirname, 'src/app/index.js');
let indexContent = fs.readFileSync(indexFile, 'utf8');

// 1. Fix Currency (Targeted replacements)
indexContent = indexContent.replace(/>\$\{worker\.price\}\/hr<\/Text>/g, '>₹{worker.price}/hr</Text>');
indexContent = indexContent.replace(/>\$\{selectedWorker\.price\} x \{bookingHours\} hrs<\/Text>/g, '>₹{selectedWorker.price} x {bookingHours} hrs</Text>');
indexContent = indexContent.replace(/>\$\{\(selectedWorker\.price \* bookingHours\) \+ 10\}<\/Text>/g, '>₹{(selectedWorker.price * bookingHours) + 10}</Text>');
indexContent = indexContent.replace(/>\$\{booking\.totalPrice\}<\/Text>/g, '>₹{booking.totalPrice}</Text>');
indexContent = indexContent.replace(/workerPrice\} \/hr/g, 'workerPrice} /hr'); // cleanup if needed

// 2. Fix Styles & Dark Mode
if (indexContent.includes('const styles = StyleSheet.create({')) {
  indexContent = indexContent.replace(
    /const styles = StyleSheet\.create\(\{/,
    'const createStyles = (theme) => StyleSheet.create({'
  );

  // In HomeDashboard, add the useMemo
  indexContent = indexContent.replace(
    /const theme = Colors\[isDarkMode \? 'dark' : 'light'\];/,
    `const theme = Colors[isDarkMode ? 'dark' : 'light'];\n  const styles = React.useMemo(() => createStyles(theme), [isDarkMode]);`
  );
}

// 3. Implement Real-Time Sync (Interval polling)
// Modify fetchData
indexContent = indexContent.replace(
  /const fetchData = async \(\) => \{\n    setLoading\(true\);/,
  `const fetchData = async (silent = false) => {\n    if (!silent) setLoading(true);`
);

// Modify useEffect
indexContent = indexContent.replace(
  /useEffect\(\(\) => \{\n    if \(session\) fetchData\(\);\n  \}, \[role, session\]\);/,
  `useEffect(() => {
    if (session) {
      fetchData();
      const interval = setInterval(() => {
        fetchData(true);
      }, 5000);
      return () => clearInterval(interval);
    }
  }, [role, session]);`
);

fs.writeFileSync(indexFile, indexContent);

// Fix remaining $ in booking-detail.js and wallet.js if needed
['booking-detail.js', 'wallet.js'].forEach(file => {
  const fp = path.join(__dirname, 'src/app', file);
  if (fs.existsSync(fp)) {
    let content = fs.readFileSync(fp, 'utf8');
    content = content.replace(/>\$\{([a-zA-Z0-9_.]+)\}/g, '>₹{$1}');
    content = content.replace(/>\$\{([a-zA-Z0-9_.]+) \+ ([a-zA-Z0-9_.]+)\}/g, '>₹{$1 + $2}');
    fs.writeFileSync(fp, content);
  }
});

console.log('Fixed bugs and added sync.');
