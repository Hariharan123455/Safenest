const fs = require('fs');
const path = require('path');

const files = [
  'src/app/index.js',
  'src/app/booking-detail.js',
  'src/app/wallet.js'
];

files.forEach(file => {
  const filePath = path.join(__dirname, file);
  if (fs.existsSync(filePath)) {
    let content = fs.readFileSync(filePath, 'utf8');
    
    // Replace $ followed by a number with ₹
    content = content.replace(/\$([0-9]+)/g, '₹$1');
    // Replace ${...} where it meant a currency symbol like `$${worker.price}`
    content = content.replace(/\$\$\{/g, '₹${');
    // Replace $1,240.00 with ₹1,240.00
    content = content.replace(/\$([0-9,.]+)/g, '₹$1');
    
    fs.writeFileSync(filePath, content);
    console.log(`Updated currency in ${file}`);
  }
});
