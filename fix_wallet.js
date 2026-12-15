const fs = require('fs');
const path = require('path');

const walletFile = path.join(__dirname, 'src/app/wallet.js');
let content = fs.readFileSync(walletFile, 'utf8');

// Fix $ signs
content = content.replace(/\$\{userProfile\?\.walletBalance\.toFixed\(2\)\}/g, '₹{userProfile?.walletBalance.toFixed(2)}');
content = content.replace(/>\$</g, '>₹<');
content = content.replace(/\+\$/g, '+₹');
content = content.replace(/-\$/g, '-₹');
content = content.replace(/\$([0-9.,]+)/g, '₹$1');
content = content.replace(/\{\isDeposit \? '\+' \: '-'\}\\\$Math/g, "{isDeposit ? '+' : '-'}₹{Math");
// Handle template literals like `{isDeposit ? '+' : '-'}$`
content = content.replace(/'\+' \: '-'\}\$/g, "'+' : '-'}₹");

// In handleTopup, remove backend dependency because Expo Go emulator might not reach local IP.
// Just open the modal immediately.
const newHandleTopup = `
  const handleTopup = async () => {
    const amount = parseFloat(topupAmount);
    if (isNaN(amount) || amount <= 0) {
      Alert.alert("Invalid Amount", "Please enter a valid deposit amount.");
      return;
    }
    setRazorpayModalVisible(true);
  };
`;

const startIdx = content.indexOf('const handleTopup = async () => {');
const endIdx = content.indexOf('const finalizeDeposit = async () => {');
if (startIdx !== -1 && endIdx !== -1) {
  content = content.substring(0, startIdx) + newHandleTopup + '\n\n' + content.substring(endIdx);
}

// In generateRazorpayHTML, remove the order_id field
content = content.replace(/"order_id": "\$\{rzpOrderId\}",/, '');

fs.writeFileSync(walletFile, content);
console.log('Fixed wallet.');
