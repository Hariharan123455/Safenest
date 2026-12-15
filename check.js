const fs = require('fs');
const path = require('path');

['booking-detail.js', 'wallet.js', 'index.js'].forEach(file => {
  const fp = path.join(__dirname, 'src/app', file);
  if (fs.existsSync(fp)) {
    let content = fs.readFileSync(fp, 'utf8');
    
    // Replace standalone $ that wasn't caught by the regex
    content = content.replace(/\$/g, '₹');
    
    // Wait, replacing ALL $ is dangerous if $ is used in regex or string interpolation!
    // We already replaced the common ones. Let's see if there are any literal $ characters left that are followed by numbers or brackets.
    // Let's just do a smarter replace.
    // In React Native JSX, $ is rarely used except for money or template literals.
    // If it is inside backticks, like `${amount}`, we shouldn't replace $ but we should add ₹ inside the text or just replace the $ in the string.
  }
});
