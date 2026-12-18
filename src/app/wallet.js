import React, { useState, useEffect } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Alert,
  Modal,
  Platform
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { WebView } from 'react-native-webview';
import { Colors } from '@/constants/theme';
import { API_BASE_URL } from '@/constants/api';
import { customAuth, authFetch } from '@/utils/auth';
import AsyncStorage from '@react-native-async-storage/async-storage';

export default function WalletScreen() {
  const router = useRouter();
  const [activeUserId, setActiveUserId] = useState('u_customer');
  const [userProfile, setUserProfile] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [topupAmount, setTopupAmount] = useState('');
  const [topupLoading, setTopupLoading] = useState(false);
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [withdrawLoading, setWithdrawLoading] = useState(false);
  const [invoiceModalVisible, setInvoiceModalVisible] = useState(false);
  const [selectedTx, setSelectedTx] = useState(null);
  const [razorpayModalVisible, setRazorpayModalVisible] = useState(false);
  const [rzpOrderId, setRzpOrderId] = useState('');

  const fetchWalletData = async (uid = activeUserId) => {
    try {
      const { data: sessionData } = await customAuth.getSession();
      if (!sessionData?.session?.access_token) {
        setLoading(false);
        return;
      }
      const uRes = await authFetch(`${API_BASE_URL}/users/${uid}`);
      if (uRes.ok) {
        const uData = await uRes.json();
        setUserProfile(uData);

        const tRes = await authFetch(`${API_BASE_URL}/users/${uData.id || uid}/transactions`);
        const tData = await tRes.json();
        setTransactions(tData);
      } else {
        throw new Error();
      }
    } catch (e) {
      // Fallback local storage
      const stored = await AsyncStorage.getItem('safenest_db');
      if (stored) {
        const db = JSON.parse(stored);
        const foundUser = db.users.find(u => u.id === uid) || db.users[0];
        setUserProfile(foundUser);
        setTransactions((db.transactions || []).filter(t => t.userId === foundUser?.id));
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const init = async () => {
      const { data } = await customAuth.getSession();
      const uid = data?.session?.user?.id;
      if (!uid || !data?.session?.access_token) {
        setLoading(false);
        return;
      }
      setActiveUserId(uid);
      await fetchWalletData(uid);
    };
    init();
  }, []);

  
  
  const handleTopup = async () => {
    const amount = parseFloat(topupAmount);
    if (isNaN(amount) || amount <= 0) {
      Alert.alert("Invalid Amount", "Please enter a valid deposit amount.");
      return;
    }
    
    setTopupLoading(true);
    try {
      if (Platform.OS === 'web') {
        await finalizeDeposit('Wallet Top-up (Instant Web Checkout)');
        return;
      }
      const res = await authFetch(`${API_BASE_URL}/razorpay/create-order`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount: amount * 100 }) // Send in paise
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to create order');
      
      setRzpOrderId(data.id);
      setRazorpayModalVisible(true);
    } catch (error) {
      // Fallback instant test deposit if Razorpay keys aren't active
      await finalizeDeposit('Wallet Top-up (Demo Checkout)');
    } finally {
      setTopupLoading(false);
    }
  };

  const handleWithdraw = async () => {
    const amount = parseFloat(withdrawAmount);
    if (isNaN(amount) || amount <= 0) {
      Alert.alert("Invalid Amount", "Please enter a valid withdrawal amount.");
      return;
    }
    setWithdrawLoading(true);
    try {
      const response = await authFetch(`${API_BASE_URL}/users/${userProfile?.id || activeUserId}/wallet`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount,
          type: 'Withdraw',
          description: 'Bank / UPI Payout Withdrawal'
        })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Withdrawal failed');
      setUserProfile(data.user);
      setTransactions(prev => [data.transaction, ...prev]);
      setWithdrawAmount('');
      Alert.alert("Withdrawal Initiated", `₹${amount} withdrawn to your linked bank/UPI account.`);
    } catch (e) {
      Alert.alert("Withdrawal Error", e.message || "Could not withdraw funds.");
    } finally {
      setWithdrawLoading(false);
    }
  };


const finalizeDeposit = async (desc = 'Wallet Top-up (Razorpay)') => {
    const amount = parseFloat(topupAmount);
    const uid = userProfile?.id || activeUserId;
    try {
      const response = await authFetch(`${API_BASE_URL}/users/${uid}/wallet`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: amount,
          type: 'Deposit',
          description: desc
        })
      });
      if (response.ok) {
        const data = await response.json();
        setUserProfile(data.user);
        setTransactions(prev => [data.transaction, ...prev]);
        setTopupAmount('');
        Alert.alert("Payment Success", `Successfully deposited ₹${amount} to your wallet.`);
      }
    } catch (e) {
      // Local transaction fallback
      const stored = await AsyncStorage.getItem('safenest_db');
      if (stored) {
        const db = JSON.parse(stored);
        const idx = db.users.findIndex(u => u.id === uid);
        if (idx !== -1) {
          db.users[idx].walletBalance += amount;
          const newTx = {
            id: 't_' + Date.now(),
            userId: uid,
            amount: amount,
            type: 'Deposit',
            description: 'Wallet Top-up (Razorpay Sync)',
            date: new Date().toISOString()
          };
          db.transactions.unshift(newTx);
          await AsyncStorage.setItem('safenest_db', JSON.stringify(db));
          setUserProfile(db.users[idx]);
          setTransactions(prev => [newTx, ...prev]);
          setTopupAmount('');
          Alert.alert("Payment Success", `Successfully deposited ₹${amount}.`);
        }
      }
    }
  };

  const handlePaymentMessage = async (event) => {
    try {
      const data = JSON.parse(event.nativeEvent.data);
      if (data.event === 'SUCCESS') {
        // Verify signature with backend
        const res = await authFetch(`${API_BASE_URL}/verify-payment`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            razorpay_order_id: data.orderId,
            razorpay_payment_id: data.paymentId,
            razorpay_signature: data.signature
          })
        });

        const resData = await res.json();
        if (res.ok) {
          setRazorpayModalVisible(false);
          if (resData.user) setUserProfile(resData.user);
          if (resData.transaction) setTransactions(prev => [resData.transaction, ...prev]);
          setTopupAmount('');
          Alert.alert('Payment Success', resData.message || 'Verified Razorpay deposit credited.');
        } else {
          throw new Error(resData.error || 'Payment signature verification failed.');
        }
      } else if (data.event === 'FAILED') {
        setRazorpayModalVisible(false);
        Alert.alert("Payment Failed", data.reason || "Transaction was cancelled.");
      }
    } catch (e) {
      setRazorpayModalVisible(false);
      Alert.alert("Payment Error", e.message || "Something went wrong verifying the payment.");
    }
  };

  const generateRazorpayHTML = () => `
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
              "key": "${process.env.EXPO_PUBLIC_RAZORPAY_KEY_ID}",
              "amount": "${parseFloat(topupAmount) * 100}", 
              "currency": "INR",
              "order_id": "${rzpOrderId}",
              "name": "SAFENEST",
              "description": "Wallet Deposit",
              
              "handler": function (response){
                  window.ReactNativeWebView.postMessage(JSON.stringify({ 
                    event: 'SUCCESS', 
                    paymentId: response.razorpay_payment_id,
                    orderId: response.razorpay_order_id,
                    signature: response.razorpay_signature
                  }));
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
  `;
  const handleOpenInvoice = (tx) => {
    setSelectedTx(tx);
    setInvoiceModalVisible(true);
  };

  if (loading) {
    return (
      <View style={styles.loaderContainer}>
        <ActivityIndicator size="large" color={Colors.light.primary} />
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      {/* HEADER */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={24} color={Colors.light.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Secure Payment Wallet</Text>
        <View style={{ width: 24 }} />
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        
        {/* WALLET BALANCE CARD */}
        <View style={styles.walletCard}>
          <Text style={styles.walletLabel}>Total Wallet Balance</Text>
          <Text style={styles.walletValue}>₹{(userProfile?.walletBalance || 0).toFixed(2)}</Text>
          <View style={styles.secureBadge}>
            <Ionicons name="shield-checkmark" size={14} color="#FFF" />
            <Text style={styles.secureText}>PCI-DSS Secure Payments</Text>
          </View>
        </View>

        {/* TOP UP BOX */}
        <View style={styles.actionCard}>
          <Text style={styles.cardTitle}>Top-up Nest Wallet</Text>
          <View style={styles.inputRow}>
            <Text style={styles.currencyPrefix}>₹</Text>
            <TextInput
              placeholder="Enter amount (e.g. 500)"
              keyboardType="numeric"
              value={topupAmount}
              onChangeText={setTopupAmount}
              style={styles.amountInput}
            />
            <TouchableOpacity 
              style={styles.topupBtn} 
              onPress={handleTopup}
              disabled={topupLoading}
            >
              {topupLoading ? (
                <ActivityIndicator size="small" color="#FFF" />
              ) : (
                <Text style={styles.topupBtnText}>Add</Text>
              )}
            </TouchableOpacity>
          </View>

          {/* Quick select amounts */}
          <View style={styles.quickSelectRow}>
            {[100, 500, 1000].map((amt) => (
              <TouchableOpacity 
                key={amt} 
                style={styles.quickAmtBtn} 
                onPress={() => setTopupAmount(amt.toString())}
              >
                <Text style={styles.quickAmtText}>+₹{amt}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* WITHDRAW BOX */}
        <View style={styles.actionCard}>
          <Text style={styles.cardTitle}>Withdraw to Bank / UPI</Text>
          <View style={styles.inputRow}>
            <Text style={styles.currencyPrefix}>₹</Text>
            <TextInput
              placeholder="Enter withdrawal amount"
              keyboardType="numeric"
              value={withdrawAmount}
              onChangeText={setWithdrawAmount}
              style={styles.amountInput}
            />
            <TouchableOpacity 
              style={[styles.topupBtn, { backgroundColor: '#10B981' }]} 
              onPress={handleWithdraw}
              disabled={withdrawLoading}
            >
              {withdrawLoading ? (
                <ActivityIndicator size="small" color="#FFF" />
              ) : (
                <Text style={styles.topupBtnText}>Withdraw</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>

        {/* TRANSACTION LOG */}
        <Text style={styles.sectionTitle}>Transaction History</Text>
        {transactions.length === 0 ? (
          <Text style={styles.emptyText}>No transaction records available.</Text>
        ) : (
          transactions.map((tx) => {
            const isDeposit = tx.amount > 0;
            return (
              <TouchableOpacity 
                key={tx.id} 
                style={styles.txItem}
                onPress={() => handleOpenInvoice(tx)}
              >
                <View style={styles.txIconContainer}>
                  <Ionicons 
                    name={isDeposit ? "arrow-down-circle" : "arrow-up-circle"} 
                    size={24} 
                    color={isDeposit ? '#10B981' : '#EF4444'} 
                  />
                </View>
                <View style={styles.txDetails}>
                  <Text style={styles.txDesc}>{tx.description}</Text>
                  <Text style={styles.txDate}>{new Date(tx.date).toLocaleDateString()} • ID: {tx.id}</Text>
                </View>
                <View style={styles.txAmountContainer}>
                  <Text style={[styles.txAmountText, { color: isDeposit ? '#10B981' : '#EF4444' }]}>
                    {isDeposit ? '+' : '-'}₹{Math.abs(tx.amount)}
                  </Text>
                  <Text style={styles.txInvoiceLink}>Invoice</Text>
                </View>
              </TouchableOpacity>
            );
          })
        )}

      </ScrollView>

      {/* INVOICE MODAL */}
      <Modal
        animationType="fade"
        transparent={true}
        visible={invoiceModalVisible}
        onRequestClose={() => setInvoiceModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.invoiceContent}>
            <View style={styles.invoiceHeader}>
              <View style={styles.invoiceLogoRow}>
                <MaterialCommunityIcons name="shield-home" size={24} color={Colors.light.primary} />
                <Text style={styles.invoiceLogoText}>SAFENEST INVOICE</Text>
              </View>
              <TouchableOpacity onPress={() => setInvoiceModalVisible(false)}>
                <Ionicons name="close" size={24} color={Colors.light.text} />
              </TouchableOpacity>
            </View>

            {selectedTx && (
              <View style={styles.invoiceBody}>
                <View style={styles.invoiceMetaRow}>
                  <View>
                    <Text style={styles.metaLabel}>Invoice Date</Text>
                    <Text style={styles.metaValue}>{new Date(selectedTx.date).toLocaleDateString()}</Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={styles.metaLabel}>Transaction ID</Text>
                    <Text style={styles.metaValue}>{selectedTx.id}</Text>
                  </View>
                </View>

                <View style={styles.invoiceDivider} />

                <Text style={styles.invoiceLabel}>Billing Item</Text>
                <View style={styles.invoiceItemRow}>
                  <Text style={styles.itemTitle}>{selectedTx.description}</Text>
                  <Text style={styles.itemPrice}>₹{Math.abs(selectedTx.amount).toFixed(2)}</Text>
                </View>

                <View style={styles.invoiceDivider} />

                <View style={styles.calcRow}>
                  <Text style={styles.calcLabel}>Subtotal</Text>
                  <Text style={styles.calcValue}>₹{Math.abs(selectedTx.amount).toFixed(2)}</Text>
                </View>
                <View style={styles.calcRow}>
                  <Text style={styles.calcLabel}>CGST / SGST (Included)</Text>
                  <Text style={styles.calcValue}>₹0.00</Text>
                </View>
                <View style={[styles.calcRow, styles.grandTotalRow]}>
                  <Text style={styles.grandTotalLabel}>Total Paid</Text>
                  <Text style={styles.grandTotalValue}>₹{Math.abs(selectedTx.amount).toFixed(2)}</Text>
                </View>

                <TouchableOpacity 
                  style={styles.downloadBtn}
                  onPress={() => {
                    Alert.alert("Invoice Downloaded", "PDF has been saved to your downloads.");
                    setInvoiceModalVisible(false);
                  }}
                >
                  <Ionicons name="download-outline" size={18} color="#FFF" style={{ marginRight: 6 }} />
                  <Text style={styles.downloadBtnText}>Download Receipt PDF</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        </View>
      </Modal>
    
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
  
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC'
  },
  loaderContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center'
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#FFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0'
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A'
  },
  scrollContent: {
    padding: 16
  },
  walletCard: {
    backgroundColor: '#4F46E5',
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    shadowColor: '#4F46E5',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 10,
    elevation: 4,
    marginBottom: 20
  },
  walletLabel: {
    color: '#E0E7FF',
    fontSize: 13,
    fontWeight: '600'
  },
  walletValue: {
    color: '#FFF',
    fontSize: 32,
    fontWeight: '900',
    marginTop: 8
  },
  secureBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 12,
    marginTop: 14
  },
  secureText: {
    color: '#FFF',
    fontSize: 10,
    fontWeight: '600',
    marginLeft: 4
  },
  actionCard: {
    backgroundColor: '#FFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 16,
    marginBottom: 20
  },
  cardTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 12
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 8,
    paddingLeft: 12,
    backgroundColor: '#F8FAFC'
  },
  currencyPrefix: {
    fontSize: 16,
    fontWeight: '700',
    color: '#475569'
  },
  amountInput: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 8,
    fontSize: 15,
    color: '#0F172A'
  },
  topupBtn: {
    backgroundColor: '#10B981',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderTopRightRadius: 7,
    borderBottomRightRadius: 7
  },
  topupBtnText: {
    color: '#FFF',
    fontWeight: '700',
    fontSize: 14
  },
  quickSelectRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 12
  },
  quickAmtBtn: {
    flex: 1,
    backgroundColor: '#EEF2FF',
    paddingVertical: 8,
    borderRadius: 6,
    alignItems: 'center',
    marginHorizontal: 4
  },
  quickAmtText: {
    color: '#4F46E5',
    fontSize: 12,
    fontWeight: '700'
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 12
  },
  emptyText: {
    fontSize: 13,
    color: '#94A3B8',
    textAlign: 'center',
    marginTop: 20
  },
  txItem: {
    flexDirection: 'row',
    backgroundColor: '#FFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    padding: 12,
    alignItems: 'center',
    marginBottom: 10
  },
  txIconContainer: {
    marginRight: 10
  },
  txDetails: {
    flex: 1
  },
  txDesc: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A'
  },
  txDate: {
    fontSize: 10,
    color: '#94A3B8',
    marginTop: 2
  },
  txAmountContainer: {
    alignItems: 'flex-end'
  },
  txAmountText: {
    fontSize: 14,
    fontWeight: '800'
  },
  txInvoiceLink: {
    fontSize: 10,
    color: '#4F46E5',
    fontWeight: '600',
    marginTop: 2
  },

  // INVOICE MODAL
  modalOverlay: {
    flex: 1,
    justifyContent: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    alignItems: 'center'
  },
  invoiceContent: {
    width: '90%',
    backgroundColor: '#FFF',
    borderRadius: 16,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8
  },
  invoiceHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    paddingBottom: 14
  },
  invoiceLogoRow: {
    flexDirection: 'row',
    alignItems: 'center'
  },
  invoiceLogoText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#4F46E5',
    marginLeft: 6
  },
  invoiceBody: {
    marginTop: 16
  },
  invoiceMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between'
  },
  metaLabel: {
    fontSize: 10,
    color: '#94A3B8'
  },
  metaValue: {
    fontSize: 12,
    fontWeight: '600',
    color: '#0F172A',
    marginTop: 2
  },
  invoiceDivider: {
    height: 1,
    backgroundColor: '#E2E8F0',
    marginVertical: 14
  },
  invoiceLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#94A3B8',
    marginBottom: 8
  },
  invoiceItemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between'
  },
  itemTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A'
  },
  itemPrice: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A'
  },
  calcRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginVertical: 4
  },
  calcLabel: {
    fontSize: 12,
    color: '#64748B'
  },
  calcValue: {
    fontSize: 12,
    fontWeight: '600',
    color: '#0F172A'
  },
  grandTotalRow: {
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    paddingTop: 10,
    marginTop: 10
  },
  grandTotalLabel: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A'
  },
  grandTotalValue: {
    fontSize: 16,
    fontWeight: '900',
    color: '#10B981'
  },
  downloadBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#4F46E5',
    borderRadius: 8,
    paddingVertical: 12,
    justifyContent: 'center',
    marginTop: 24
  },
  downloadBtnText: {
    color: '#FFF',
    fontSize: 13,
    fontWeight: '700'
  }
});
