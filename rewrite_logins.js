const fs = require('fs');
const path = require('path');

const generateCustomerLogin = () => `import React, { useState } from 'react';
import { StyleSheet, Text, View, TextInput, TouchableOpacity, KeyboardAvoidingView, Platform, ActivityIndicator, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '@/constants/theme';
import { supabase } from '@/utils/supabase';
import { StatusBar } from 'expo-status-bar';

export default function CustomerLoginScreen() {
  const router = useRouter();
  const [authMode, setAuthMode] = useState('EMAIL'); // EMAIL or PHONE
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [step, setStep] = useState('INPUT'); // INPUT or OTP
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const handleEmailLogin = async () => {
    if (!email || !password) {
      Alert.alert('Required Fields', 'Please enter both email and password.');
      return;
    }
    setLoading(true);
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      if (data.session) router.replace({ pathname: '/', params: { forceRole: 'customer' } });
    } catch (error) {
      Alert.alert('Login Failed', error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleEmailSignup = async () => {
    if (!email || !password) {
      Alert.alert('Required Fields', 'Please enter both email and password.');
      return;
    }
    setLoading(true);
    try {
      const { data, error } = await supabase.auth.signUp({ email, password });
      if (error) throw error;
      Alert.alert('Signup Success', 'Please check your email to verify your account, or sign in if auto-confirmed.');
      if (data.session) router.replace({ pathname: '/', params: { forceRole: 'customer' } });
    } catch (error) {
      Alert.alert('Signup Failed', error.message);
    } finally {
      setLoading(false);
    }
  };

  const requestOTP = async () => {
    if (!phone || phone.length < 10) {
      Alert.alert('Invalid Phone', 'Please enter a valid phone number with country code (e.g., +91...)');
      return;
    }
    setLoading(true);
    try {
      const { error } = await supabase.auth.signInWithOtp({ phone });
      if (error) throw error;
      setStep('OTP');
    } catch (error) {
      Alert.alert('OTP Request Error', error.message + "\\n\\nTo use real SMS, ensure you have an SMS provider configured in Supabase (e.g. Twilio).");
    } finally {
      setLoading(false);
    }
  };

  const verifyOTP = async () => {
    if (!otp || otp.length < 6) return;
    setLoading(true);
    try {
      const { data, error } = await supabase.auth.verifyOtp({ phone, token: otp, type: 'sms' });
      if (error) throw error;
      if (data.session) router.replace({ pathname: '/', params: { forceRole: 'customer' } });
    } catch (error) {
      Alert.alert('Verification Error', error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="dark" />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.keyboardView}>
        <TouchableOpacity style={styles.backBtn} onPress={() => { if(step === 'OTP') setStep('INPUT'); else router.back(); }}>
          <Ionicons name="arrow-back" size={24} color={Colors.light.text} />
        </TouchableOpacity>

        <View style={styles.header}>
          <Text style={styles.title}>Customer Login</Text>
          <Text style={styles.subtitle}>Access verified domestic services securely.</Text>
        </View>

        {step === 'INPUT' && (
          <View style={styles.tabContainer}>
            <TouchableOpacity style={[styles.tab, authMode === 'EMAIL' && styles.activeTab]} onPress={() => setAuthMode('EMAIL')}>
              <Text style={[styles.tabText, authMode === 'EMAIL' && styles.activeTabText]}>Email</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.tab, authMode === 'PHONE' && styles.activeTab]} onPress={() => setAuthMode('PHONE')}>
              <Text style={[styles.tabText, authMode === 'PHONE' && styles.activeTabText]}>Phone</Text>
            </TouchableOpacity>
          </View>
        )}

        <View style={styles.form}>
          {step === 'INPUT' && authMode === 'EMAIL' && (
            <View>
              <Text style={styles.label}>Email Address</Text>
              <View style={styles.inputContainer}>
                <Ionicons name="mail-outline" size={20} color={Colors.light.textSecondary} style={styles.inputIcon} />
                <TextInput style={styles.input} placeholder="user@gmail.com" placeholderTextColor={Colors.light.indicator} keyboardType="email-address" value={email} onChangeText={setEmail} autoCapitalize="none" />
              </View>

              <Text style={styles.label}>Password</Text>
              <View style={styles.inputContainer}>
                <Ionicons name="lock-closed-outline" size={20} color={Colors.light.textSecondary} style={styles.inputIcon} />
                <TextInput style={styles.input} placeholder="••••••••" placeholderTextColor={Colors.light.indicator} secureTextEntry={!showPassword} value={password} onChangeText={setPassword} />
                <TouchableOpacity onPress={() => setShowPassword(!showPassword)}><Ionicons name={showPassword ? "eye-off-outline" : "eye-outline"} size={20} color={Colors.light.textSecondary} /></TouchableOpacity>
              </View>

              <TouchableOpacity style={styles.primaryBtn} onPress={handleEmailLogin} disabled={loading}>
                {loading ? <ActivityIndicator color="#FFF" /> : <Text style={styles.btnText}>Login with Email</Text>}
              </TouchableOpacity>
              <TouchableOpacity style={styles.outlineBtn} onPress={handleEmailSignup} disabled={loading}>
                <Text style={styles.outlineBtnText}>Create Account</Text>
              </TouchableOpacity>
            </View>
          )}

          {step === 'INPUT' && authMode === 'PHONE' && (
            <View>
              <Text style={styles.label}>Mobile Number</Text>
              <View style={styles.inputContainer}>
                <Ionicons name="call-outline" size={20} color={Colors.light.textSecondary} style={styles.inputIcon} />
                <TextInput style={styles.input} placeholder="+1 234 567 8900" placeholderTextColor={Colors.light.indicator} keyboardType="phone-pad" value={phone} onChangeText={setPhone} autoCapitalize="none" />
              </View>

              <TouchableOpacity style={styles.primaryBtn} onPress={requestOTP} disabled={loading}>
                {loading ? <ActivityIndicator color="#FFF" /> : <Text style={styles.btnText}>Send OTP</Text>}
              </TouchableOpacity>
            </View>
          )}

          {step === 'OTP' && (
            <View>
              <Text style={styles.label}>Enter Verification Code sent to {phone}</Text>
              <View style={styles.inputContainer}>
                <Ionicons name="keypad-outline" size={20} color={Colors.light.textSecondary} style={styles.inputIcon} />
                <TextInput style={styles.input} placeholder="123456" placeholderTextColor={Colors.light.indicator} keyboardType="number-pad" value={otp} onChangeText={setOtp} maxLength={6} />
              </View>

              <TouchableOpacity style={styles.primaryBtn} onPress={verifyOTP} disabled={loading}>
                {loading ? <ActivityIndicator color="#FFF" /> : <Text style={styles.btnText}>Verify & Login</Text>}
              </TouchableOpacity>
            </View>
          )}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.light.background },
  keyboardView: { flex: 1, padding: 24 },
  backBtn: { width: 40, height: 40, justifyContent: 'center', marginBottom: 20 },
  header: { marginBottom: 24 },
  title: { fontSize: 28, fontWeight: '800', color: Colors.light.text, marginBottom: 8 },
  subtitle: { fontSize: 15, color: Colors.light.textSecondary, lineHeight: 22 },
  tabContainer: { flexDirection: 'row', backgroundColor: '#E2E8F0', borderRadius: 8, padding: 4, marginBottom: 24 },
  tab: { flex: 1, paddingVertical: 8, alignItems: 'center', borderRadius: 6 },
  activeTab: { backgroundColor: '#FFFFFF', shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.1, shadowRadius: 2, elevation: 2 },
  tabText: { fontSize: 14, fontWeight: '600', color: Colors.light.textSecondary },
  activeTabText: { color: Colors.light.primary },
  form: { flex: 1 },
  label: { fontSize: 14, fontWeight: '600', color: Colors.light.text, marginBottom: 8 },
  inputContainer: { flexDirection: 'row', alignItems: 'center', backgroundColor: Colors.light.card, borderWidth: 1, borderColor: Colors.light.border, borderRadius: 12, marginBottom: 20, height: 56, paddingHorizontal: 16 },
  inputIcon: { marginRight: 12 },
  input: { flex: 1, fontSize: 16, color: Colors.light.text },
  primaryBtn: { backgroundColor: Colors.light.primary, height: 56, borderRadius: 12, justifyContent: 'center', alignItems: 'center', marginBottom: 12 },
  btnText: { color: '#FFF', fontSize: 16, fontWeight: '700' },
  outlineBtn: { height: 56, borderRadius: 12, justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: Colors.light.primary },
  outlineBtnText: { color: Colors.light.primary, fontSize: 16, fontWeight: '600' },
});
`;

const generateWorkerLogin = () => `import React, { useState } from 'react';
import { StyleSheet, Text, View, TextInput, TouchableOpacity, KeyboardAvoidingView, Platform, ActivityIndicator, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '@/constants/theme';
import { supabase } from '@/utils/supabase';
import { StatusBar } from 'expo-status-bar';

export default function WorkerLoginScreen() {
  const router = useRouter();
  const [authMode, setAuthMode] = useState('EMAIL');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [step, setStep] = useState('INPUT');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const handleEmailLogin = async () => {
    if (!email || !password) {
      Alert.alert('Required Fields', 'Please enter both email and password.');
      return;
    }
    setLoading(true);
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      if (data.session) router.replace({ pathname: '/', params: { forceRole: 'worker' } });
    } catch (error) {
      Alert.alert('Login Failed', error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleEmailSignup = async () => {
    if (!email || !password) {
      Alert.alert('Required Fields', 'Please enter both email and password.');
      return;
    }
    setLoading(true);
    try {
      const { data, error } = await supabase.auth.signUp({ email, password });
      if (error) throw error;
      Alert.alert('Signup Success', 'Please check your email to verify your account, or sign in if auto-confirmed.');
      if (data.session) router.replace({ pathname: '/', params: { forceRole: 'worker' } });
    } catch (error) {
      Alert.alert('Signup Failed', error.message);
    } finally {
      setLoading(false);
    }
  };

  const requestOTP = async () => {
    if (!phone || phone.length < 10) {
      Alert.alert('Invalid Phone', 'Please enter a valid phone number with country code.');
      return;
    }
    setLoading(true);
    try {
      const { error } = await supabase.auth.signInWithOtp({ phone });
      if (error) throw error;
      setStep('OTP');
    } catch (error) {
      Alert.alert('OTP Request Error', error.message + "\\n\\nTo use real SMS, ensure you have an SMS provider configured in Supabase (e.g. Twilio).");
    } finally {
      setLoading(false);
    }
  };

  const verifyOTP = async () => {
    if (!otp || otp.length < 6) return;
    setLoading(true);
    try {
      const { data, error } = await supabase.auth.verifyOtp({ phone, token: otp, type: 'sms' });
      if (error) throw error;
      if (data.session) router.replace({ pathname: '/', params: { forceRole: 'worker' } });
    } catch (error) {
      Alert.alert('Verification Error', error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="light" />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.keyboardView}>
        <TouchableOpacity style={styles.backBtn} onPress={() => { if(step === 'OTP') setStep('INPUT'); else router.back(); }}>
          <Ionicons name="arrow-back" size={24} color="#FFF" />
        </TouchableOpacity>

        <View style={styles.header}>
          <View style={styles.workerBadge}>
            <Ionicons name="briefcase" size={20} color={Colors.light.accent} />
            <Text style={styles.workerBadgeText}>Worker Portal</Text>
          </View>
          <Text style={styles.title}>Welcome Back</Text>
        </View>

        {step === 'INPUT' && (
          <View style={styles.tabContainer}>
            <TouchableOpacity style={[styles.tab, authMode === 'EMAIL' && styles.activeTab]} onPress={() => setAuthMode('EMAIL')}>
              <Text style={[styles.tabText, authMode === 'EMAIL' && styles.activeTabText]}>Email</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.tab, authMode === 'PHONE' && styles.activeTab]} onPress={() => setAuthMode('PHONE')}>
              <Text style={[styles.tabText, authMode === 'PHONE' && styles.activeTabText]}>Phone</Text>
            </TouchableOpacity>
          </View>
        )}

        <View style={styles.form}>
          {step === 'INPUT' && authMode === 'EMAIL' && (
            <View>
              <Text style={styles.label}>Email Address</Text>
              <View style={styles.inputContainer}>
                <Ionicons name="mail-outline" size={20} color="#94A3B8" style={styles.inputIcon} />
                <TextInput style={styles.input} placeholder="worker@gmail.com" placeholderTextColor="#475569" keyboardType="email-address" value={email} onChangeText={setEmail} autoCapitalize="none" />
              </View>

              <Text style={styles.label}>Password</Text>
              <View style={styles.inputContainer}>
                <Ionicons name="lock-closed-outline" size={20} color="#94A3B8" style={styles.inputIcon} />
                <TextInput style={styles.input} placeholder="••••••••" placeholderTextColor="#475569" secureTextEntry={!showPassword} value={password} onChangeText={setPassword} />
                <TouchableOpacity onPress={() => setShowPassword(!showPassword)}><Ionicons name={showPassword ? "eye-off-outline" : "eye-outline"} size={20} color="#94A3B8" /></TouchableOpacity>
              </View>

              <TouchableOpacity style={styles.primaryBtn} onPress={handleEmailLogin} disabled={loading}>
                {loading ? <ActivityIndicator color="#0F172A" /> : <Text style={styles.btnText}>Login with Email</Text>}
              </TouchableOpacity>
              <TouchableOpacity style={styles.outlineBtn} onPress={handleEmailSignup} disabled={loading}>
                <Text style={styles.outlineBtnText}>Create Account</Text>
              </TouchableOpacity>
            </View>
          )}

          {step === 'INPUT' && authMode === 'PHONE' && (
            <View>
              <Text style={styles.label}>Mobile Number</Text>
              <View style={styles.inputContainer}>
                <Ionicons name="call-outline" size={20} color="#94A3B8" style={styles.inputIcon} />
                <TextInput style={styles.input} placeholder="+1 234 567 8900" placeholderTextColor="#475569" keyboardType="phone-pad" value={phone} onChangeText={setPhone} autoCapitalize="none" />
              </View>

              <TouchableOpacity style={styles.primaryBtn} onPress={requestOTP} disabled={loading}>
                {loading ? <ActivityIndicator color="#0F172A" /> : <Text style={styles.btnText}>Send Verification Code</Text>}
              </TouchableOpacity>
            </View>
          )}

          {step === 'OTP' && (
            <View>
              <Text style={styles.label}>Enter Verification Code sent to {phone}</Text>
              <View style={styles.inputContainer}>
                <Ionicons name="keypad-outline" size={20} color="#94A3B8" style={styles.inputIcon} />
                <TextInput style={styles.input} placeholder="123456" placeholderTextColor="#475569" keyboardType="number-pad" value={otp} onChangeText={setOtp} maxLength={6} />
              </View>

              <TouchableOpacity style={styles.primaryBtn} onPress={verifyOTP} disabled={loading}>
                {loading ? <ActivityIndicator color="#0F172A" /> : <Text style={styles.btnText}>Verify & Login</Text>}
              </TouchableOpacity>
            </View>
          )}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0F172A' },
  keyboardView: { flex: 1, padding: 24 },
  backBtn: { width: 40, height: 40, justifyContent: 'center', marginBottom: 20 },
  header: { marginBottom: 24 },
  workerBadge: { flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(16, 185, 129, 0.1)', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20, alignSelf: 'flex-start', marginBottom: 16 },
  workerBadgeText: { color: Colors.light.accent, fontWeight: '700', fontSize: 14, marginLeft: 6 },
  title: { fontSize: 32, fontWeight: '800', color: '#FFF', marginBottom: 10 },
  tabContainer: { flexDirection: 'row', backgroundColor: '#1E293B', borderRadius: 8, padding: 4, marginBottom: 24 },
  tab: { flex: 1, paddingVertical: 8, alignItems: 'center', borderRadius: 6 },
  activeTab: { backgroundColor: '#334155' },
  tabText: { fontSize: 14, fontWeight: '600', color: '#94A3B8' },
  activeTabText: { color: Colors.light.accent },
  form: { flex: 1 },
  label: { fontSize: 14, fontWeight: '600', color: '#E2E8F0', marginBottom: 8 },
  inputContainer: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#1E293B', borderWidth: 1, borderColor: '#334155', borderRadius: 12, marginBottom: 20, height: 56, paddingHorizontal: 16 },
  inputIcon: { marginRight: 12 },
  input: { flex: 1, fontSize: 16, color: '#FFF' },
  primaryBtn: { backgroundColor: Colors.light.accent, height: 56, borderRadius: 12, justifyContent: 'center', alignItems: 'center', marginBottom: 12 },
  btnText: { color: '#0F172A', fontSize: 16, fontWeight: '800' },
  outlineBtn: { height: 56, borderRadius: 12, justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: Colors.light.accent },
  outlineBtnText: { color: Colors.light.accent, fontSize: 16, fontWeight: '600' },
});
`;

fs.writeFileSync(path.join(__dirname, 'src/app/login-customer.js'), generateCustomerLogin());
fs.writeFileSync(path.join(__dirname, 'src/app/login-worker.js'), generateWorkerLogin());

console.log('Login files updated with Email and Phone toggles.');
