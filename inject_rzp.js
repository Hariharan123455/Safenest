const fs = require('fs');
const path = require('path');

// 1. Update server.js
const serverFile = path.join(__dirname, 'server.js');
let serverContent = fs.readFileSync(serverFile, 'utf8');

const rzpSetup = `
const Razorpay = require('razorpay');
const razorpay = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID || '',
  key_secret: process.env.RAZORPAY_KEY_SECRET || '',
});

app.post('/api/razorpay/create-order', async (req, res) => {
  try {
    const amount = parseInt(req.body.amount);
    const options = {
      amount: amount * 100, // paise
      currency: "INR",
      receipt: "rcpt_" + Date.now()
    };
    const order = await razorpay.orders.create(options);
    res.json(order);
  } catch (error) {
    console.log(error);
    res.status(500).json({ error: "Error creating order" });
  }
});
`;

if (!serverContent.includes("razorpay/create-order")) {
  serverContent = serverContent.replace(
    /app\.listen\(PORT, '0\.0\.0\.0'/,
    `${rzpSetup}\napp.listen(PORT, '0.0.0.0'`
  );
  fs.writeFileSync(serverFile, serverContent);
  console.log("Updated server.js");
}

// 2. Update wallet.js
const walletFile = path.join(__dirname, 'src/app/wallet.js');
let walletContent = fs.readFileSync(walletFile, 'utf8');

if (!walletContent.includes("import { WebView }")) {
  // Imports
  walletContent = walletContent.replace(
    /import \{ useRouter \} from 'expo-router';/,
    `import { useRouter } from 'expo-router';\nimport { WebView } from 'react-native-webview';`
  );

  // States
  walletContent = walletContent.replace(
    /const \[selectedTx, setSelectedTx\] = useState\(null\);/,
    `const [selectedTx, setSelectedTx] = useState(null);\n  const [razorpayModalVisible, setRazorpayModalVisible] = useState(false);\n  const [rzpOrderId, setRzpOrderId] = useState('');`
  );

  // Modify handleTopup to fetch order and open modal
  const newHandleTopup = `
  const handleTopup = async () => {
    const amount = parseFloat(topupAmount);
    if (isNaN(amount) || amount <= 0) {
      Alert.alert("Invalid Amount", "Please enter a valid deposit amount.");
      return;
    }
    setTopupLoading(true);
    try {
      const response = await fetch(\`\${API_BASE_URL}/razorpay/create-order\`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount: amount })
      });
      if (response.ok) {
        const orderData = await response.json();
        setRzpOrderId(orderData.id);
        setRazorpayModalVisible(true);
      } else {
        throw new Error();
      }
    } catch (e) {
      Alert.alert("Error", "Could not connect to payment gateway.");
    } finally {
      setTopupLoading(false);
    }
  };

  const finalizeDeposit = async () => {
    const amount = parseFloat(topupAmount);
    try {
      const response = await fetch(\`\${API_BASE_URL}/users/u1/wallet\`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: amount,
          type: 'Deposit',
          description: 'Wallet Top-up (Razorpay)'
        })
      });
      if (response.ok) {
        const data = await response.json();
        setUserProfile(data.user);
        setTransactions(prev => [data.transaction, ...prev]);
        setTopupAmount('');
        Alert.alert("Payment Success", \`Successfully deposited ₹\${amount} to your wallet.\`);
      }
    } catch (e) {
      // Local transaction fallback
      const stored = await AsyncStorage.getItem('safenest_db');
      if (stored) {
        const db = JSON.parse(stored);
        const idx = db.users.findIndex(u => u.id === 'u1');
        db.users[idx].walletBalance += amount;
        const newTx = {
          id: 't_' + Date.now(),
          userId: 'u1',
          amount: amount,
          type: 'Deposit',
          description: 'Wallet Top-up (Razorpay Sync)',
          date: new Date().toISOString()
        };
        db.transactions.unshift(newTx);
        await AsyncStorage.setItem('safenest_db', JSON.stringify(db));
        setUserProfile(db.users[idx]);
        setTransactions(db.transactions);
        setTopupAmount('');
        Alert.alert("Payment Success", \`Successfully deposited ₹\${amount}.\`);
      }
    }
  };

  const handlePaymentMessage = (event) => {
    try {
      const data = JSON.parse(event.nativeEvent.data);
      if (data.event === 'SUCCESS') {
        setRazorpayModalVisible(false);
        finalizeDeposit();
      } else if (data.event === 'FAILED') {
        setRazorpayModalVisible(false);
        Alert.alert("Payment Failed", data.reason || "Transaction was cancelled.");
      }
    } catch (e) {
      setRazorpayModalVisible(false);
    }
  };

  const generateRazorpayHTML = () => \`
    <html>
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=0">
        <style>
          body { background-color: #fff; height: 100vh; margin: 0; display: flex; justify-content: center; align-items: center; flex-direction: column; font-family: sans-serif; }
          .loader { border: 4px solid #f3f3f3; border-top: 4px solid #4F46E5; border-radius: 50%; width: 40px; height: 40px; animation: spin 1s linear infinite; }
          @keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }
        </style>
      </head>
      <body>
        <div class="loader"></div>
        <h3 style="color: #4F46E5; margin-top: 20px;">Initializing secure payment...</h3>
        <script src="https://checkout.razorpay.com/v1/checkout.js"></script>
        <script>
          setTimeout(() => {
            var options = {
              "key": "${process.env.EXPO_PUBLIC_RAZORPAY_KEY_ID || ''}",
              "amount": "\${parseFloat(topupAmount) * 100}", 
              "currency": "INR",
              "name": "SAFENEST",
              "description": "Wallet Deposit",
              "order_id": "\${rzpOrderId}",
              "handler": function (response){
                  window.ReactNativeWebView.postMessage(JSON.stringify({ event: 'SUCCESS', paymentId: response.razorpay_payment_id }));
              },
              "prefill": {
                  "name": "Customer",
                  "email": "customer@safenest.app",
                  "contact": "9999999999"
              },
              "theme": {
                  "color": "#4F46E5"
              }
            };
            var rzp1 = new Razorpay(options);
            rzp1.on('payment.failed', function (response){
                window.ReactNativeWebView.postMessage(JSON.stringify({ event: 'FAILED', reason: response.error.description }));
            });
            rzp1.open();
          }, 1000);
        </script>
      </body>
    </html>
  \`;
  `;

  // Replace handleTopup
  const startIdx = walletContent.indexOf('const handleTopup = async () => {');
  const endIdx = walletContent.indexOf('const handleOpenInvoice = (tx) => {');
  
  if (startIdx !== -1 && endIdx !== -1) {
    walletContent = walletContent.substring(0, startIdx) + newHandleTopup + walletContent.substring(endIdx);
  }

  // Add Modal
  const modalCode = `
      {/* RAZORPAY MODAL */}
      <Modal
        visible={razorpayModalVisible}
        animationType="slide"
        onRequestClose={() => setRazorpayModalVisible(false)}
      >
        <SafeAreaView style={{ flex: 1, backgroundColor: '#FFF' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', padding: 16, borderBottomWidth: 1, borderColor: '#EEE' }}>
            <TouchableOpacity onPress={() => setRazorpayModalVisible(false)}>
              <Ionicons name="close" size={24} color="#333" />
            </TouchableOpacity>
            <Text style={{ marginLeft: 16, fontSize: 16, fontWeight: '700', color: '#333' }}>Secure Checkout</Text>
          </View>
          <WebView
            source={{ html: generateRazorpayHTML() }}
            onMessage={handlePaymentMessage}
            style={{ flex: 1 }}
            javaScriptEnabled={true}
          />
        </SafeAreaView>
      </Modal>
  `;

  walletContent = walletContent.replace(
    /<\/SafeAreaView>/,
    `${modalCode}\n    </SafeAreaView>`
  );

  fs.writeFileSync(walletFile, walletContent);
  console.log("Updated wallet.js");
}
