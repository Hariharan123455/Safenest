import React, { useState } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Alert,
  ScrollView,
  Dimensions
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { MaterialCommunityIcons, Ionicons } from '@expo/vector-icons';
import { Colors } from '@/constants/theme';
import { customAuth, analyzeRoleFromEmail } from '@/utils/auth';
import { StatusBar } from 'expo-status-bar';

const { width, height } = Dimensions.get('window');

export default function UnifiedLoginScreen() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('1234');
  const [showPassword, setShowPassword] = useState(false);
  const [isSignUp, setIsSignUp] = useState(false);
  const [loading, setLoading] = useState(false);
  const [activeRole, setActiveRole] = useState('customer');

  const handleAuth = async () => {
    if (!email.trim()) {
      Alert.alert('Email Required', 'Please enter your email address.');
      return;
    }
    if (!password) {
      Alert.alert('Password Required', 'Please enter your password (default: 1234).');
      return;
    }

    setLoading(true);
    try {
      if (isSignUp) {
        const { data } = await customAuth.signUp({
          email: email.trim(),
          password,
          options: { data: { role: activeRole } }
        });
        if (data?.session) {
          router.replace('/');
        }
      } else {
        const { data } = await customAuth.signInWithPassword({
          email: email.trim(),
          password
        });
        if (data?.session) {
          router.replace('/');
        }
      }
    } catch (err) {
      Alert.alert('Authentication Notice', err.message || 'Login failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const fillQuickDemo = (demoEmail, demoRole) => {
    setEmail(demoEmail);
    setPassword('1234');
    setActiveRole(demoRole);
  };

  const getRoleTheme = (role) => {
    switch (role) {
      case 'admin':
        return {
          title: 'Admin / Dispatch Portal',
          icon: 'shield-account',
          color: '#8B5CF6',
          bg: '#2E1065',
          border: '#A78BFA'
        };
      case 'worker':
        return {
          title: 'Worker Portal',
          icon: 'briefcase-account',
          color: '#10B981',
          bg: '#064E3B',
          border: '#34D399'
        };
      default:
        return {
          title: 'Customer Portal',
          icon: 'account-group',
          color: '#3B82F6',
          bg: '#1E3A8A',
          border: '#60A5FA'
        };
    }
  };

  const roleStyle = getRoleTheme(activeRole);

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="light" />
      <View style={styles.background}>
        <View style={styles.topGlow} />
        <View style={styles.bottomGlow} />
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* Header Brand */}
          <View style={styles.header}>
            <View style={styles.logoBadge}>
              <MaterialCommunityIcons name="shield-home" size={40} color="#FFFFFF" />
            </View>
            <Text style={styles.brandTitle}>SAFENEST</Text>
            <Text style={styles.brandSubtitle}>AI-Powered Domestic Assistance & Safety</Text>
          </View>

          {/* Quick Demo Access Bar */}
          <View style={styles.demoSection}>
            <Text style={styles.demoSectionTitle}>⚡ 1-Tap Quick Roles</Text>
            <View style={styles.demoChipsRow}>
              <TouchableOpacity
                style={[
                  styles.demoChip,
                  email === 'customer@test.com' && styles.demoChipActive,
                  { borderColor: '#3B82F6' }
                ]}
                onPress={() => fillQuickDemo('customer@test.com', 'customer')}
              >
                <Ionicons name="people" size={16} color="#3B82F6" />
                <Text style={styles.demoChipText}>Customer</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.demoChip,
                  email === 'worker@test.com' && styles.demoChipActive,
                  { borderColor: '#10B981' }
                ]}
                onPress={() => fillQuickDemo('worker@test.com', 'worker')}
              >
                <Ionicons name="briefcase" size={16} color="#10B981" />
                <Text style={styles.demoChipText}>Worker (Priya)</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.demoChip,
                  email === 'admin@test.com' && styles.demoChipActive,
                  { borderColor: '#8B5CF6' }
                ]}
                onPress={() => fillQuickDemo('admin@test.com', 'admin')}
              >
                <MaterialCommunityIcons name="shield-crown" size={16} color="#8B5CF6" />
                <Text style={styles.demoChipText}>Admin</Text>
              </TouchableOpacity>
            </View>

            <Text style={[styles.demoSectionTitle, { marginTop: 12, marginBottom: 6 }]}>👷 Specific Worker Portals</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingVertical: 2 }}>
              <TouchableOpacity
                style={[styles.miniWorkerChip, email === 'priya.worker@test.com' && styles.miniWorkerChipActive]}
                onPress={() => fillQuickDemo('priya.worker@test.com', 'worker')}
              >
                <Text style={styles.miniWorkerChipText}>🍳 Priya (Cook)</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.miniWorkerChip, email === 'rajesh.worker@test.com' && styles.miniWorkerChipActive]}
                onPress={() => fillQuickDemo('rajesh.worker@test.com', 'worker')}
              >
                <Text style={styles.miniWorkerChipText}>🧹 Rajesh (Cleaner)</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.miniWorkerChip, email === 'anita.worker@test.com' && styles.miniWorkerChipActive]}
                onPress={() => fillQuickDemo('anita.worker@test.com', 'worker')}
              >
                <Text style={styles.miniWorkerChipText}>👶 Anita (Babysitter)</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.miniWorkerChip, email === 'vikram.worker@test.com' && styles.miniWorkerChipActive]}
                onPress={() => fillQuickDemo('vikram.worker@test.com', 'worker')}
              >
                <Text style={styles.miniWorkerChipText}>🚗 Vikram (Driver)</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.miniWorkerChip, email === 'amit.worker@test.com' && styles.miniWorkerChipActive]}
                onPress={() => fillQuickDemo('amit.worker@test.com', 'worker')}
              >
                <Text style={styles.miniWorkerChipText}>⚡ Amit (Electrician)</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>

          {/* Main Auth Card */}
          <View style={styles.authCard}>
            {/* Dynamic Role Detector Banner */}
            <View style={[styles.roleDetectorBanner, { backgroundColor: roleStyle.bg, borderColor: roleStyle.border }]}>
              <MaterialCommunityIcons name={roleStyle.icon} size={22} color={roleStyle.color} />
              <View style={styles.roleDetectorTextContainer}>
                <Text style={[styles.roleDetectorBadge, { color: roleStyle.color }]}>
                  {activeRole.toUpperCase()} ROLE
                </Text>
                <Text style={styles.roleDetectorSubtitle}>
                  Routing to: {roleStyle.title}
                </Text>
              </View>
            </View>

            {/* Mode Switcher */}
            <View style={styles.tabContainer}>
              <TouchableOpacity
                style={[styles.tabBtn, !isSignUp && styles.activeTabBtn]}
                onPress={() => setIsSignUp(false)}
              >
                <Text style={[styles.tabText, !isSignUp && styles.activeTabText]}>Sign In</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.tabBtn, isSignUp && styles.activeTabBtn]}
                onPress={() => setIsSignUp(true)}
              >
                <Text style={[styles.tabText, isSignUp && styles.activeTabText]}>Create Account</Text>
              </TouchableOpacity>
            </View>

            {/* Email Input */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Email Address</Text>
              <View style={styles.inputWrapper}>
                <Ionicons name="mail-outline" size={20} color="#94A3B8" style={styles.inputIcon} />
                <TextInput
                  style={styles.textInput}
                  placeholder="e.g. customer@test.com / worker@test.com"
                  placeholderTextColor="#64748B"
                  value={email}
                  onChangeText={(text) => {
                    setEmail(text);
                    setActiveRole(analyzeRoleFromEmail(text));
                  }}
                  autoCapitalize="none"
                  keyboardType="email-address"
                />
              </View>
              <Text style={styles.helperText}>
                💡 Email keyword determines your portal (e.g. worker, admin, or customer).
              </Text>
            </View>

            {/* Password Input */}
            <View style={styles.inputGroup}>
              <View style={styles.labelRow}>
                <Text style={styles.inputLabel}>Password</Text>
                <Text style={styles.demoPasswordHint}>Demo: 1234</Text>
              </View>
              <View style={styles.inputWrapper}>
                <Ionicons name="lock-closed-outline" size={20} color="#94A3B8" style={styles.inputIcon} />
                <TextInput
                  style={styles.textInput}
                  placeholder="Enter password"
                  placeholderTextColor="#64748B"
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry={!showPassword}
                />
                <TouchableOpacity
                  onPress={() => setShowPassword(!showPassword)}
                  style={styles.eyeBtn}
                >
                  <Ionicons
                    name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                    size={20}
                    color="#94A3B8"
                  />
                </TouchableOpacity>
              </View>
            </View>

            {/* Submit Action Button */}
            <TouchableOpacity
              style={[styles.submitButton, { backgroundColor: roleStyle.color }]}
              onPress={handleAuth}
              disabled={loading}
              activeOpacity={0.85}
            >
              {loading ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <View style={styles.btnContent}>
                  <Text style={styles.submitButtonText}>
                    {isSignUp ? `Register as ${activeRole}` : `Enter ${activeRole.toUpperCase()} Portal`}
                  </Text>
                  <Ionicons name="arrow-forward" size={20} color="#FFFFFF" />
                </View>
              )}
            </TouchableOpacity>
          </View>

          {/* Security & Info Footer */}
          <View style={styles.footer}>
            <MaterialCommunityIcons name="shield-check" size={18} color="#10B981" />
            <Text style={styles.footerText}>
              256-bit Encrypted Session • AI Automated Role Verification
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0A0F1D',
  },
  background: {
    ...StyleSheet.absoluteFillObject,
    overflow: 'hidden',
  },
  topGlow: {
    position: 'absolute',
    top: -120,
    right: -80,
    width: 320,
    height: 320,
    borderRadius: 160,
    backgroundColor: '#4F46E5',
    opacity: 0.22,
  },
  bottomGlow: {
    position: 'absolute',
    bottom: -100,
    left: -80,
    width: 300,
    height: 300,
    borderRadius: 150,
    backgroundColor: '#10B981',
    opacity: 0.15,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingVertical: 24,
    justifyContent: 'center',
    minHeight: height * 0.92,
  },
  header: {
    alignItems: 'center',
    marginBottom: 20,
  },
  logoBadge: {
    width: 72,
    height: 72,
    borderRadius: 22,
    backgroundColor: '#4F46E5',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
    shadowColor: '#4F46E5',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.5,
    shadowRadius: 12,
    elevation: 8,
  },
  brandTitle: {
    fontSize: 28,
    fontWeight: '800',
    color: '#F8FAFC',
    letterSpacing: 2,
  },
  brandSubtitle: {
    fontSize: 13,
    color: '#94A3B8',
    marginTop: 4,
    textAlign: 'center',
  },
  demoSection: {
    marginBottom: 16,
    backgroundColor: '#131D31',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#1E293B',
  },
  demoSectionTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#CBD5E1',
    marginBottom: 10,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  demoChipsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  demoChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    paddingHorizontal: 6,
    borderRadius: 10,
    backgroundColor: '#0F172A',
    borderWidth: 1.5,
    gap: 5,
  },
  demoChipActive: {
    backgroundColor: '#1E293B',
    transform: [{ scale: 1.02 }],
  },
  demoChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#F1F5F9',
  },
  miniWorkerChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#0F172A',
    borderWidth: 1,
    borderColor: '#334155',
  },
  miniWorkerChipActive: {
    backgroundColor: '#065F46',
    borderColor: '#10B981',
  },
  miniWorkerChipText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#E2E8F0',
  },
  authCard: {
    backgroundColor: '#131D31',
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: '#1E2B45',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.35,
    shadowRadius: 20,
    elevation: 10,
  },
  roleDetectorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 16,
    gap: 12,
  },
  roleDetectorTextContainer: {
    flex: 1,
  },
  roleDetectorBadge: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
  },
  roleDetectorSubtitle: {
    fontSize: 13,
    fontWeight: '600',
    color: '#F8FAFC',
    marginTop: 2,
  },
  tabContainer: {
    flexDirection: 'row',
    backgroundColor: '#0B1120',
    borderRadius: 12,
    padding: 4,
    marginBottom: 18,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    borderRadius: 8,
  },
  activeTabBtn: {
    backgroundColor: '#1E293B',
  },
  tabText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#64748B',
  },
  activeTabText: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  inputGroup: {
    marginBottom: 16,
  },
  labelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  inputLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#E2E8F0',
    marginBottom: 6,
  },
  demoPasswordHint: {
    fontSize: 11,
    color: '#10B981',
    fontWeight: '700',
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0B1120',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#1E293B',
    paddingHorizontal: 12,
    height: 48,
  },
  inputIcon: {
    marginRight: 10,
  },
  textInput: {
    flex: 1,
    fontSize: 14,
    color: '#F8FAFC',
    height: '100%',
  },
  eyeBtn: {
    padding: 4,
  },
  helperText: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 5,
  },
  submitButton: {
    height: 52,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
  },
  btnContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  submitButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 20,
  },
  footerText: {
    fontSize: 11,
    color: '#64748B',
    fontWeight: '500',
  },
});
