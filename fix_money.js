const fs = require('fs');
const path = require('path');

['booking-detail.js', 'wallet.js', 'index.js'].forEach(file => {
  const fp = path.join(__dirname, 'src/app', file);
  if (fs.existsSync(fp)) {
    let content = fs.readFileSync(fp, 'utf8');
    
    // Fix literal string interpolations `$${var}` to `₹${var}`
    content = content.replace(/\$\$\{([a-zA-Z0-9_.]+)\}/g, '₹${$1}');
    
    // Fix JSX values `>${var}` to `>₹{var}`
    content = content.replace(/>\$\{([a-zA-Z0-9_.]+)\}/g, '>₹{$1}');
    
    // Fix JSX numbers `>$500` to `>₹500`
    content = content.replace(/>\$([0-9.,]+)/g, '>₹$1');
    
    // Fix standard strings `"$200"` to `"₹200"`
    content = content.replace(/["']\$([0-9.,]+)["']/g, '"₹$1"');
    
    // Fix `Total: $`
    content = content.replace(/Total: \$/g, 'Total: ₹');

    // Fix `Balance: $`
    content = content.replace(/Balance \$/g, 'Balance ₹');

    // Fix `amount: -$` or similar, actually no, the user just wants the symbol changed.
    content = content.replace(/\$([0-9]+)/g, '₹$1');

    fs.writeFileSync(fp, content);
  }
});

console.log('Fixed money symbols.');
