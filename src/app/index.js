import React, { useState, useEffect, useMemo } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Switch,
  Image,
  ActivityIndicator,
  Alert,
  Modal,
  Dimensions,
  Platform
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Colors } from '@/constants/theme';
import { API_BASE_URL } from '@/constants/api';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { customAuth, analyzeRoleFromEmail, authFetch } from '@/utils/auth';
import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import * as Location from 'expo-location';
import * as LocalAuthentication from 'expo-local-authentication';
import MapTilerView from '@/components/MapTilerView';

const { width, height } = Dimensions.get('window');

export default function HomeDashboard() {
  const router = useRouter();
  const [role, setRole] = useState('customer');
  const [session, setSession] = useState(null);
  const [isDarkMode, setIsDarkMode] = useState(false);
  const theme = Colors[isDarkMode ? 'dark' : 'light'];
  const styles = useMemo(() => createStyles(theme, isDarkMode), [isDarkMode, theme]);

  // Tab State: 'home', 'bookings', 'map', 'settings'
  const [activeTab, setActiveTab] = useState('home');

  // Data states
  const [workers, setWorkers] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [userProfile, setUserProfile] = useState({ id: 'u_customer', name: 'User', walletBalance: 2500, emergencyContacts: ['+191191191'] });
  const [adminStats, setAdminStats] = useState(null);
  
  // Dual OTP Verification Modal State
  const [otpModalVisible, setOtpModalVisible] = useState(false);
  const [otpType, setOtpType] = useState('start'); // 'start' (OTP 1) or 'end' (OTP 2)
  const [inputOtp, setInputOtp] = useState('');
  const [targetBooking, setTargetBooking] = useState(null);
  const [isVerifyingOtp, setIsVerifyingOtp] = useState(false);
  
  const [loading, setLoading] = useState(true);
  const [serverOnline, setServerOnline] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [bookingsFilter, setBookingsFilter] = useState('All'); // 'All', 'Active', 'Completed'

  // Booking Modal
  const [bookingModalVisible, setBookingModalVisible] = useState(false);
  const [selectedWorker, setSelectedWorker] = useState(null);
  const [bookingHours, setBookingHours] = useState(2);
  const [bookingDateOption, setBookingDateOption] = useState('Today');
  const [bookingTime, setBookingTime] = useState('12:00 PM');
  const [bookingLocation, setBookingLocation] = useState('74 Green Valley Avenue, Downtown');
  const [isSubmittingBooking, setIsSubmittingBooking] = useState(false);

  // Worker Profile Detail & Reviews Modal
  const [workerDetailModalVisible, setWorkerDetailModalVisible] = useState(false);
  const [workerDetailData, setWorkerDetailData] = useState(null);
  const [loadingWorkerDetail, setLoadingWorkerDetail] = useState(false);
  
  // Worker profile & KYC modal
  const [kycFormVisible, setKycFormVisible] = useState(false);
  const [workerName, setWorkerName] = useState('');
  const [workerCategory, setWorkerCategory] = useState('Cleaner');
  const [workerPrice, setWorkerPrice] = useState('200');
  const [workerAadhaar, setWorkerAadhaar] = useState('');
  const [workerPan, setWorkerPan] = useState('');

  // Location tracking state
  const [userCoords, setUserCoords] = useState({ latitude: 12.9716, longitude: 77.5946 });
  const [locationPermission, setLocationPermission] = useState('pending'); // 'granted', 'denied', 'pending'
  const [isLocating, setIsLocating] = useState(false);

  // Settings & Emergency contacts state
  const [newEmergencyPhone, setNewEmergencyPhone] = useState('');
  const [highAccuracyGps, setHighAccuracyGps] = useState(true);
  const [biometricLock, setBiometricLock] = useState(true);

  // Categories
  const categories = [
    { name: 'Cleaner', icon: 'home-outline', color: '#3B82F6' },
    { name: 'Cook', icon: 'restaurant-outline', color: '#10B981' },
    { name: 'Babysitter', icon: 'baby-carriage', color: '#EC4899', isMci: true },
    { name: 'Driver', icon: 'car-outline', color: '#F59E0B' },
    { name: 'Plumber', icon: 'water-pump', color: '#06B6D4', isMci: true },
    { name: 'Electrician', icon: 'flash-outline', color: '#8B5CF6' },
    { name: 'Gardener', icon: 'flower-outline', color: '#84CC16' },
    { name: 'Caretaker', icon: 'shield-account-outline', color: '#64748B', isMci: true }
  ];

  const requestUserLocation = async () => {
    setIsLocating(true);
    try {
      if (Platform.OS !== 'web') {
        const { status } = await Location.requestForegroundPermissionsAsync();
        setLocationPermission(status);
        if (status === 'granted') {
          const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
          if (loc?.coords) {
            setUserCoords({ latitude: loc.coords.latitude, longitude: loc.coords.longitude });
          }
        }
      } else {
        if (typeof navigator !== 'undefined' && navigator.geolocation) {
          navigator.geolocation.getCurrentPosition(
            (pos) => {
              setUserCoords({ latitude: pos.coords.latitude, longitude: pos.coords.longitude });
              setLocationPermission('granted');
            },
            () => setLocationPermission('denied')
          );
        } else {
          setLocationPermission('granted');
        }
      }
    } catch (err) {
      console.log('Location detection error:', err.message);
      setLocationPermission('granted'); // Fallback default
    } finally {
      setIsLocating(false);
    }
  };

  const fetchData = async (silent = false) => {
    if (!silent) setLoading(true);
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 3500);
    try {
      const response = await fetch(`${API_BASE_URL}/workers`, { signal: controller.signal });
      clearTimeout(timeoutId);
      if (response.ok) {
        setServerOnline(true);
        const workersData = await response.json();
        setWorkers(workersData);

        const bookingsRes = await authFetch(`${API_BASE_URL}/bookings`);
        if (bookingsRes.ok) {
          const bookingsData = await bookingsRes.json();
          setBookings(Array.isArray(bookingsData) ? bookingsData : []);
        }

        const activeUserId = session?.user?.id || (role === 'admin' ? 'u_admin' : (role === 'worker' ? 'u_worker' : 'u_customer'));
        const userRes = await authFetch(`${API_BASE_URL}/users/${activeUserId}`);
        if (userRes.ok) {
          const userData = await userRes.json();
          setUserProfile(userData);
        } else if (session?.user) {
          setUserProfile(session.user);
        }

        if (role === 'admin') {
          const statsRes = await authFetch(`${API_BASE_URL}/admin/stats`);
          if (statsRes.ok) {
            const statsData = await statsRes.json();
            setAdminStats(statsData);
          }
        }
      }
    } catch (error) {
      setServerOnline(false);
    } finally {
      setLoading(false);
    }
  };

  // Auth Initialization
  useEffect(() => {
    let active = true;
    const checkSession = async () => {
      const { data } = await customAuth.getSession();
      if (!active) return;
      if (!data?.session) {
        router.replace('/login');
        return;
      }
      setSession(data.session);
      const userEmail = data.session.user?.email || '';
      const userRole = data.session.user?.role || data.session.user?.user_metadata?.role || analyzeRoleFromEmail(userEmail);
      setRole(userRole);
    };

    checkSession();
    Promise.resolve().then(() => {
      if (active) {
        requestUserLocation();
      }
    });
    return () => {
      active = false;
    };
  }, []);

  // Periodic Data Polling
  useEffect(() => {
    if (session) {
      let active = true;
      Promise.resolve().then(() => {
        if (active) {
          fetchData();
        }
      });
      const interval = setInterval(() => {
        fetchData(true);
      }, 4000);
      return () => {
        active = false;
        clearInterval(interval);
      };
    }
  }, [role, session]);

  // Identify Current Worker (if role is worker)
  const currentWorker = useMemo(() => {
    if (role !== 'worker') return null;
    const sessionEmail = session?.user?.email?.toLowerCase() || '';
    const sessionWorkerId = session?.user?.workerId;
    return workers.find(w => 
      (sessionWorkerId && w.id === sessionWorkerId) ||
      (w.userId && session?.user?.id && w.userId === session.user.id) ||
      (w.email && sessionEmail && w.email.toLowerCase() === sessionEmail)
    ) || workers[0] || {};
  }, [workers, session, role]);

  // Filtered Bookings for current user / worker
  const roleBookings = useMemo(() => {
    if (role === 'worker') {
      const wId = currentWorker?.id || 'w1';
      return bookings.filter(b => b.workerId === wId || (wId === 'w1' && (b.workerId === 'w1' || b.workerId === 'w_worker')));
    } else if (role === 'customer') {
      const uId = session?.user?.id || userProfile?.id;
      return bookings.filter(b => b.userId === uId || b.userId === 'u_customer' || b.userId === 'u1');
    }
    return bookings; // admin sees all
  }, [bookings, role, currentWorker, session, userProfile]);

  const activeWorkerJobId = useMemo(() => {
    if (role !== 'worker') return null;
    const job = roleBookings.find(b => b.status === 'Accepted' || b.status === 'Active');
    return job ? job.id : null;
  }, [role, roleBookings]);

  // Worker Live GPS Streaming during Accepted/Active jobs
  useEffect(() => {
    if (role !== 'worker' || !session || !activeWorkerJobId) return;

    let subscription = null;
    let cancelled = false;

    const startWatching = async () => {
      try {
        if (Platform.OS !== 'web') {
          const { status } = await Location.requestForegroundPermissionsAsync();
          if (status !== 'granted' || cancelled) return;
          subscription = await Location.watchPositionAsync(
            { accuracy: highAccuracyGps ? Location.Accuracy.High : Location.Accuracy.Balanced, timeInterval: 8000, distanceInterval: 10 },
            (loc) => {
              if (!loc?.coords) return;
              setUserCoords({ latitude: loc.coords.latitude, longitude: loc.coords.longitude });
              authFetch(`${API_BASE_URL}/bookings/${activeWorkerJobId}/location`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ latitude: loc.coords.latitude, longitude: loc.coords.longitude })
              }).catch(() => {});
            }
          );
        }
      } catch (e) {
        console.log('GPS watch skipped:', e.message);
      }
    };

    startWatching();
    return () => {
      cancelled = true;
      if (subscription) subscription.remove();
    };
  }, [role, session, activeWorkerJobId, highAccuracyGps]);

  // Tab Bookings Filtering
  const displayedBookings = useMemo(() => {
    if (bookingsFilter === 'Active') {
      return roleBookings.filter(b => b.status === 'Pending' || b.status === 'Accepted' || b.status === 'Active');
    } else if (bookingsFilter === 'Completed') {
      return roleBookings.filter(b => b.status === 'Completed');
    }
    return roleBookings;
  }, [roleBookings, bookingsFilter]);

  // Booking action handler
  const getResolvedBookingDate = () => {
    const d = new Date();
    if (bookingDateOption === 'Tomorrow') {
      d.setDate(d.getDate() + 1);
    }
    return d.toISOString().split('T')[0];
  };

  const handleOpenWorkerDetail = async (worker) => {
    setWorkerDetailData(worker);
    setWorkerDetailModalVisible(true);
    setLoadingWorkerDetail(true);
    try {
      const res = await fetch(`${API_BASE_URL}/workers/${worker.id}`);
      if (res.ok) {
        const full = await res.json();
        setWorkerDetailData(full);
      }
    } catch (e) {
      // Keep summary worker data
    } finally {
      setLoadingWorkerDetail(false);
    }
  };

  const handleCreateBooking = async () => {
    if (!selectedWorker) return;
    const cost = selectedWorker.price * bookingHours;

    if (userProfile.walletBalance < cost) {
      Alert.alert(
        "Insufficient Balance",
        `Your wallet balance is ₹${userProfile.walletBalance}. You need ₹${cost}. Please top up.`,
        [
          { text: "Top Up Wallet", onPress: () => router.push('/wallet') },
          { text: "Cancel", style: "cancel" }
        ]
      );
      return;
    }

    setIsSubmittingBooking(true);
    try {
      const res = await authFetch(`${API_BASE_URL}/bookings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: session?.user?.id || userProfile.id,
          customerName: userProfile.name || session?.user?.email || 'Customer',
          workerId: selectedWorker.id,
          hours: bookingHours,
          date: getResolvedBookingDate(),
          time: bookingTime,
          serviceLocation: bookingLocation || 'Customer Residence, Downtown'
        })
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Booking failed');
      }

      Alert.alert("Booking Confirmed! 🎉", `Request sent to ${selectedWorker.name}. You can track it in real-time.`);
      setBookingModalVisible(false);
      fetchData();
      setActiveTab('bookings');
    } catch (err) {
      Alert.alert("Booking Notice", err.message);
    } finally {
      setIsSubmittingBooking(false);
    }
  };

  const handleCancelBooking = async (bookingId) => {
    Alert.alert(
      "Cancel Booking",
      "Cancel this booking and receive a full escrow refund to your wallet?",
      [
        { text: "Keep Booking", style: "cancel" },
        {
          text: "Cancel & Refund",
          style: "destructive",
          onPress: async () => {
            try {
              const res = await authFetch(`${API_BASE_URL}/bookings/${bookingId}/cancel`, { method: 'POST' });
              const data = await res.json();
              if (!res.ok) throw new Error(data.error || 'Cancel failed');
              Alert.alert("Refunded", data.message);
              fetchData(true);
            } catch (err) {
              Alert.alert("Cancel Notice", err.message);
            }
          }
        }
      ]
    );
  };

  const handleDeclineJob = async (bookingId) => {
    try {
      const res = await authFetch(`${API_BASE_URL}/bookings/${bookingId}/decline`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Decline failed');
      Alert.alert("Job Declined", "The customer has been notified and refunded.");
      fetchData(true);
    } catch (err) {
      Alert.alert("Notice", err.message);
    }
  };

  const verifyBiometricIfEnabled = async (reasonLabel) => {
    if (!biometricLock || Platform.OS === 'web') return true;
    try {
      const hasHw = await LocalAuthentication.hasHardwareAsync();
      const enrolled = await LocalAuthentication.isEnrolledAsync();
      if (!hasHw || !enrolled) return true;
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: reasonLabel || 'Confirm identity to continue',
        fallbackLabel: 'Use Passcode'
      });
      return result.success;
    } catch (e) {
      return true;
    }
  };

  const openOtpModal = async (booking, type) => {
    const ok = await verifyBiometricIfEnabled(
      type === 'start' ? 'Authenticate Arrival Verification' : 'Authenticate Completion Payout'
    );
    if (!ok) {
      Alert.alert('Biometric Required', 'Identity verification was cancelled.');
      return;
    }
    setTargetBooking(booking);
    setOtpType(type);
    setInputOtp('');
    setOtpModalVisible(true);
  };

  const handleVerifyOtp = async () => {
    if (!inputOtp || inputOtp.length !== 4) {
      Alert.alert('Invalid Code', 'Please enter the 4-digit code provided by the customer.');
      return;
    }
    setIsVerifyingOtp(true);
    try {
      const endpoint = otpType === 'start' ? 'verify-start-otp' : 'verify-end-otp';
      const res = await authFetch(`${API_BASE_URL}/bookings/${targetBooking.id}/${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ otp: inputOtp })
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Verification failed');
      }
      Alert.alert('Verification Success! 🎉', data.message);
      setOtpModalVisible(false);
      setInputOtp('');
      fetchData(true);
    } catch (err) {
      Alert.alert('Verification Notice', err.message);
    } finally {
      setIsVerifyingOtp(false);
    }
  };

  const handleUpdateBookingStatus = async (bookingId, nextStatus) => {
    try {
      await authFetch(`${API_BASE_URL}/bookings/${bookingId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus })
      });
      fetchData(true);
    } catch (err) {
      console.error('Update booking status error', err);
    }
  };

  const handleToggleWorkerAvailability = async (newVal) => {
    if (!currentWorker?.id) return;
    try {
      await authFetch(`${API_BASE_URL}/workers/${currentWorker.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ availability: newVal ? 'Available' : 'Busy' })
      });
      fetchData(true);
    } catch (err) {
      console.error(err);
    }
  };

  const handleRegisterWorker = async () => {
    if (!workerName || !workerAadhaar || !workerPan) {
      Alert.alert("Required Fields", "Please enter your name, Aadhaar number, and PAN number.");
      return;
    }
    try {
      await authFetch(`${API_BASE_URL}/workers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: session?.user?.id,
          email: session?.user?.email,
          name: workerName,
          category: workerCategory,
          price: parseInt(workerPrice) || 200,
          aadhaar: workerAadhaar,
          pan: workerPan
        })
      });
      Alert.alert("KYC & Profile Saved", "Your profile is active and customers can now book your service!");
      setKycFormVisible(false);
      fetchData();
    } catch (err) {
      console.error(err);
    }
  };

  const handleTopUpWallet = async (amount) => {
    try {
      const activeUserId = session?.user?.id || userProfile?.id || 'u_customer';
      const res = await authFetch(`${API_BASE_URL}/users/${activeUserId}/wallet`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount, type: 'Deposit', description: `Quick Top-up ₹${amount}` })
      });
      if (res.ok) {
        Alert.alert("Wallet Credited! 💳", `₹${amount} added successfully to your SafeNest Wallet.`);
        fetchData(true);
      }
    } catch (e) {
      Alert.alert("Error", "Could not top up wallet.");
    }
  };

  const handleAddEmergencyContact = async () => {
    const trimmed = newEmergencyPhone.trim();
    if (!trimmed || trimmed.length < 10) {
      Alert.alert("Invalid Phone", "Please enter a valid phone number (10+ digits).");
      return;
    }
    try {
      const activeUserId = session?.user?.id || userProfile?.id || 'u_customer';
      const res = await authFetch(`${API_BASE_URL}/users/${activeUserId}/emergency-contacts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: trimmed })
      });
      if (res.ok) {
        const data = await res.json();
        setUserProfile({ ...userProfile, emergencyContacts: data.emergencyContacts });
      } else {
        throw new Error('Could not save contact');
      }
      setNewEmergencyPhone('');
      Alert.alert("Contact Saved", "Emergency contact persisted for 1-tap SOS dispatch.");
    } catch (err) {
      const updatedContacts = [...(userProfile.emergencyContacts || []), trimmed];
      setUserProfile({ ...userProfile, emergencyContacts: updatedContacts });
      setNewEmergencyPhone('');
    }
  };

  const handleRemoveEmergencyContact = async (phone) => {
    try {
      const activeUserId = session?.user?.id || userProfile?.id || 'u_customer';
      const res = await authFetch(`${API_BASE_URL}/users/${activeUserId}/emergency-contacts`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone })
      });
      if (res.ok) {
        const data = await res.json();
        setUserProfile({ ...userProfile, emergencyContacts: data.emergencyContacts });
      }
    } catch (err) {
      console.error(err);
    }
  };

  const playSirenAudio = async () => {
    try {
      if (Platform.OS === 'web' && typeof Audio === 'undefined') return;
      await setAudioModeAsync({ playsInSilentMode: true });
      const player = createAudioPlayer(require('../../assets/sos-alarm.wav'));
      player.play();
      setTimeout(() => {
        try { player.remove(); } catch {}
      }, 4500);
    } catch (e) {
      console.log('Siren audio playback note:', e.message);
    }
  };

  const handleSOS = async () => {
    Alert.alert(
      "🚨 EMERGENCY SOS DISPATCH",
      "Sound loud siren and transmit live GPS coordinates to SafeNest Central Dispatch & Emergency Contacts?",
      [
        { text: "Cancel", style: "cancel" },
        { 
          text: "YES, SOUND ALARM", 
          style: "destructive",
          onPress: async () => {
            playSirenAudio();
            try {
              const activeBooking = roleBookings.find(b => b.status === 'Active' || b.status === 'Accepted') || roleBookings[0];
              const bookingId = activeBooking ? activeBooking.id : 'b1';
              await authFetch(`${API_BASE_URL}/bookings/${bookingId}/sos`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  customerName: userProfile?.name || session?.user?.email || 'SafeNest User',
                  triggeredBy: role,
                  location: userCoords,
                  details: `Emergency SOS triggered by ${userProfile?.name || role} at (${userCoords.latitude.toFixed(4)}, ${userCoords.longitude.toFixed(4)}).`
                })
              });
              Alert.alert("ALARM ACTIVE", "Siren activated and Central Dispatch has received your live beacon.");
              fetchData(true);
            } catch (err) {
              console.error(err);
            }
          }
        }
      ]
    );
  };

  // Admin Actions
  const handleAdminKycAction = async (workerId, action) => {
    try {
      const res = await authFetch(`${API_BASE_URL}/admin/kyc/${workerId}/${action}`, { method: 'POST' });
      if (res.ok) {
        Alert.alert(
          action === 'approve' ? 'KYC Approved' : 'KYC Rejected',
          `Worker verification status updated.`
        );
        fetchData(true);
      }
    } catch (e) {
      Alert.alert('Error', 'Could not update KYC status.');
    }
  };

  const handleAdminResolveAlert = async (alertId) => {
    try {
      const res = await authFetch(`${API_BASE_URL}/admin/alerts/${alertId}/resolve`, { method: 'POST' });
      if (res.ok) {
        Alert.alert('SOS Resolved', 'Emergency alert marked as resolved.');
        fetchData(true);
      }
    } catch (e) {
      Alert.alert('Error', 'Could not resolve alert.');
    }
  };

  const handleAdminResolveIncident = async (incidentId) => {
    try {
      const res = await authFetch(`${API_BASE_URL}/admin/incidents/${incidentId}/resolve`, { method: 'POST' });
      if (res.ok) {
        Alert.alert('Incident Resolved', 'Safety compliance ticket closed.');
        fetchData(true);
      }
    } catch (e) {
      Alert.alert('Error', 'Could not resolve incident.');
    }
  };

  const openEditWorkerKyc = () => {
    setWorkerName(currentWorker?.name || userProfile?.name || '');
    setWorkerCategory(currentWorker?.category || 'Cleaner');
    setWorkerPrice(String(currentWorker?.price || 200));
    setWorkerAadhaar(currentWorker?.kycDocs?.aadhaar || '');
    setWorkerPan(currentWorker?.kycDocs?.pan || '');
    setKycFormVisible(true);
  };

  // Filtered workers for search
  const filteredWorkers = workers.filter(w => {
    const matchesQuery = w.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
                         w.category?.toLowerCase().includes(searchQuery.toLowerCase()) ||
                         w.location?.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesCategory = selectedCategory ? w.category === selectedCategory : true;
    return matchesQuery && matchesCategory;
  });

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]} edges={['top', 'left', 'right']}>
      {/* Network Header Banner */}
      <View style={[styles.networkStatus, serverOnline ? styles.online : styles.offline]}>
        <Ionicons name={serverOnline ? "cloud-done-outline" : "cloud-offline-outline"} size={13} color="#FFF" />
        <Text style={styles.networkStatusText}>
          {serverOnline ? "Live SafeNest API Backend Connected" : "Local Storage Persisted Mode"}
        </Text>
      </View>

      {/* Header Panel */}
      <View style={styles.header}>
        <View style={styles.headerLogoContainer}>
          <MaterialCommunityIcons name="shield-home" size={26} color={theme.primary} />
          <Text style={styles.logoText}>SAFENEST</Text>
        </View>
        
        <View style={styles.headerActions}>
          <TouchableOpacity onPress={() => setIsDarkMode(!isDarkMode)} style={styles.headerIconBtn}>
            <Ionicons name={isDarkMode ? 'sunny' : 'moon'} size={20} color={theme.text} />
          </TouchableOpacity>
          <TouchableOpacity onPress={() => setActiveTab('settings')} style={styles.headerWalletChip}>
            <Ionicons name="wallet-outline" size={16} color="#10B981" />
            <Text style={styles.headerWalletText}>₹{userProfile.walletBalance || 0}</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => router.push('/ai-assistant')} style={styles.headerIconBtn}>
            <Ionicons name="sparkles" size={20} color="#10B981" />
          </TouchableOpacity>
        </View>
      </View>

      {/* Active Role Portal Banner */}
      <View style={[
        styles.activePortalHeader,
        role === 'admin' && styles.portalAdmin,
        role === 'worker' && styles.portalWorker,
        role === 'customer' && styles.portalCustomer
      ]}>
        <View style={styles.portalLeft}>
          <MaterialCommunityIcons 
            name={role === 'admin' ? "shield-crown" : (role === 'worker' ? "briefcase-account" : "account-group")} 
            size={20} 
            color="#FFF" 
          />
          <View style={styles.portalTextWrap}>
            <Text style={styles.portalTitle}>
              {role === 'admin' ? '🛡️ ADMIN / DISPATCH PORTAL' : (role === 'worker' ? `👷 WORKER PORTAL (${currentWorker?.name || 'Pro'})` : '👤 CUSTOMER PORTAL')}
            </Text>
            <Text style={styles.portalUserEmail} numberOfLines={1}>
              {session?.user?.email || `${role}@test.com`}
            </Text>
          </View>
        </View>
        <TouchableOpacity
          style={styles.switchRoleBtn}
          onPress={async () => {
            await customAuth.signOut();
            router.replace('/login');
          }}
        >
          <Ionicons name="swap-horizontal" size={13} color="#FFF" />
          <Text style={styles.switchRoleText}>Switch</Text>
        </TouchableOpacity>
      </View>

      {/* MAIN TAB CONTENT */}
      {loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={theme.primary} />
          <Text style={styles.loadingText}>Syncing SafeNest Live Hub...</Text>
        </View>
      ) : (
        <View style={{ flex: 1 }}>
          {/* TAB 1: HOME */}
          {activeTab === 'home' && (
            <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
              {/* CUSTOMER HOME */}
              {role === 'customer' && (
                <View>
                  {/* Emergency Alarm Card */}
                  <View style={styles.sosCard}>
                    <View style={styles.sosContent}>
                      <View style={styles.sosTextWrap}>
                        <Text style={styles.sosTitle}>EMERGENCY SAFETY RADAR</Text>
                        <Text style={styles.sosSubtitle}>Instant siren & live police/dispatcher connection</Text>
                      </View>
                      <TouchableOpacity style={styles.sosButton} onPress={handleSOS}>
                        <Ionicons name="alert" size={24} color="#FFF" />
                        <Text style={styles.sosButtonText}>SOS</Text>
                      </TouchableOpacity>
                    </View>
                  </View>

                  {/* Search Bar */}
                  <View style={styles.searchContainer}>
                    <Ionicons name="search" size={18} color={theme.textSecondary} style={styles.searchIcon} />
                    <TextInput
                      style={styles.searchInput}
                      placeholder="Search cooks, cleaners, drivers, electricians..."
                      placeholderTextColor={theme.textSecondary}
                      value={searchQuery}
                      onChangeText={setSearchQuery}
                    />
                    {searchQuery ? (
                      <TouchableOpacity onPress={() => setSearchQuery('')}>
                        <Ionicons name="close-circle" size={18} color={theme.textSecondary} />
                      </TouchableOpacity>
                    ) : null}
                  </View>

                  {/* Categories Row */}
                  <Text style={styles.sectionTitle}>Domestic Assistance Categories</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categoryScroll}>
                    <TouchableOpacity
                      style={[styles.categoryCard, !selectedCategory && styles.activeCategoryCard]}
                      onPress={() => setSelectedCategory(null)}
                    >
                      <View style={[styles.categoryIcon, { backgroundColor: '#EEF2FF' }]}>
                        <Ionicons name="apps-outline" size={20} color={theme.primary} />
                      </View>
                      <Text style={[styles.categoryName, !selectedCategory && styles.activeCategoryName]}>All</Text>
                    </TouchableOpacity>

                    {categories.map((cat, idx) => {
                      const isSelected = selectedCategory === cat.name;
                      return (
                        <TouchableOpacity
                          key={idx}
                          style={[styles.categoryCard, isSelected && styles.activeCategoryCard]}
                          onPress={() => setSelectedCategory(isSelected ? null : cat.name)}
                        >
                          <View style={[styles.categoryIcon, { backgroundColor: `${cat.color}15` }]}>
                            {cat.isMci ? (
                              <MaterialCommunityIcons name={cat.icon} size={20} color={cat.color} />
                            ) : (
                              <Ionicons name={cat.icon} size={20} color={cat.color} />
                            )}
                          </View>
                          <Text style={[styles.categoryName, isSelected && styles.activeCategoryName]}>{cat.name}</Text>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>

                  {/* Verified Helpers List */}
                  <View style={styles.sectionHeaderRow}>
                    <Text style={styles.sectionTitle}>Verified Professionals ({filteredWorkers.length})</Text>
                    <Text style={styles.sectionSub}>KYC Aadhaar & Police Cleared</Text>
                  </View>

                  {filteredWorkers.map((worker) => {
                    const isAvailable = worker.availability !== 'Busy' && worker.availability !== 'Offline';
                    return (
                      <View key={worker.id} style={styles.workerCard}>
                        <View style={styles.workerMainInfo}>
                          <Image
                            source={{ uri: worker.kycDocs?.photo || 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=150' }}
                            style={styles.workerAvatar}
                          />
                          <View style={styles.workerDetails}>
                            <View style={styles.workerNameRow}>
                              <Text style={styles.workerName}>{worker.name}</Text>
                              {worker.verifiedBadge && (
                                <MaterialCommunityIcons name="check-decagram" size={18} color="#10B981" />
                              )}
                            </View>
                            <Text style={styles.workerCategory}>{worker.category} • {worker.location}</Text>
                            <View style={styles.scoresRow}>
                              <View style={styles.scoreBadge}>
                                <Ionicons name="shield-checkmark" size={12} color="#10B981" />
                                <Text style={styles.scoreText}>Safety: {worker.safetyScore || 98}%</Text>
                              </View>
                              <View style={styles.scoreBadge}>
                                <Ionicons name="star" size={12} color="#FBBF24" />
                                <Text style={styles.scoreText}>{worker.rating || 4.9}</Text>
                              </View>
                            </View>
                          </View>
                          <View style={styles.workerPriceCol}>
                            <Text style={styles.priceAmount}>₹{worker.price}</Text>
                            <Text style={styles.priceUnit}>/hr</Text>
                            <View style={[styles.statusPill, isAvailable ? styles.statusOnline : styles.statusBusy]}>
                              <Text style={styles.statusPillText}>{isAvailable ? 'Available' : 'Busy'}</Text>
                            </View>
                          </View>
                        </View>

                        <View style={[styles.workerCardActions, { flexDirection: 'row', gap: 8 }]}>
                          <TouchableOpacity
                            style={[styles.bookBtn, { flex: 1, backgroundColor: isDarkMode ? '#334155' : '#EEF2FF' }]}
                            onPress={() => handleOpenWorkerDetail(worker)}
                          >
                            <Ionicons name="person-circle-outline" size={16} color={isDarkMode ? '#E2E8F0' : '#4F46E5'} />
                            <Text style={[styles.bookBtnText, { color: isDarkMode ? '#E2E8F0' : '#4F46E5' }]}>Profile</Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={[styles.bookBtn, { flex: 1.5 }, !isAvailable && styles.bookBtnDisabled]}
                            onPress={() => {
                              setSelectedWorker(worker);
                              setBookingModalVisible(true);
                            }}
                          >
                            <Ionicons name="calendar-outline" size={16} color="#FFF" />
                            <Text style={styles.bookBtnText}>Book Service</Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    );
                  })}
                </View>
              )}

              {/* WORKER HOME */}
              {role === 'worker' && (
                <View>
                  {/* Worker Duty Card */}
                  <View style={styles.workerDutyCard}>
                    <View style={styles.workerDutyHeader}>
                      <View>
                        <Text style={styles.workerDutyTitle}>Live Duty: {currentWorker?.name || 'Worker'}</Text>
                        <Text style={styles.workerDutySub}>{currentWorker?.category} • {currentWorker?.email || session?.user?.email}</Text>
                      </View>
                      <View style={[styles.statusBadge, currentWorker?.kycStatus === 'Approved' ? styles.statusApproved : styles.statusPending]}>
                        <Text style={styles.statusText}>{currentWorker?.kycStatus || 'Approved'}</Text>
                      </View>
                    </View>

                    <View style={styles.dutyMetricsRow}>
                      <View style={styles.dutyMetric}>
                        <Text style={styles.dutyMetricLabel}>Wallet Balance</Text>
                        <Text style={styles.dutyMetricVal}>₹{userProfile.walletBalance || 0}</Text>
                      </View>
                      <View style={styles.dutyDivider} />
                      <View style={styles.dutyMetric}>
                        <Text style={styles.dutyMetricLabel}>Assigned Jobs</Text>
                        <Text style={styles.dutyMetricVal}>{roleBookings.length}</Text>
                      </View>
                      <View style={styles.dutyDivider} />
                      <View style={styles.dutyMetric}>
                        <Text style={styles.dutyMetricLabel}>Safety Rating</Text>
                        <Text style={styles.dutyMetricVal}>⭐ {currentWorker?.rating || 4.9}</Text>
                      </View>
                    </View>

                    <View style={styles.toggleRow}>
                      <View>
                        <Text style={styles.toggleLabel}>Online Availability</Text>
                        <Text style={styles.toggleSub}>
                          {currentWorker?.availability !== 'Busy' ? '🟢 Ready for customer bookings' : '🔴 Currently Busy / Offline'}
                        </Text>
                      </View>
                      <Switch
                        value={currentWorker?.availability !== 'Busy'}
                        onValueChange={handleToggleWorkerAvailability}
                        trackColor={{ false: "#767577", true: "#10B981" }}
                      />
                    </View>

                    <TouchableOpacity
                      style={[styles.workerOtpBtn, { backgroundColor: '#4F46E5', marginTop: 12 }]}
                      onPress={openEditWorkerKyc}
                    >
                      <Ionicons name="id-card-outline" size={16} color="#FFF" />
                      <Text style={styles.workerOtpBtnText}>Edit Worker Profile & KYC Docs</Text>
                    </TouchableOpacity>
                  </View>

                  {/* Active / Incoming Jobs Quick View */}
                  <View style={styles.sectionHeaderRow}>
                    <Text style={styles.sectionTitle}>Incoming Job Requests ({roleBookings.length})</Text>
                    <TouchableOpacity onPress={() => setActiveTab('bookings')}>
                      <Text style={styles.linkText}>View All →</Text>
                    </TouchableOpacity>
                  </View>

                  {roleBookings.slice(0, 3).map((booking) => (
                    <View key={booking.id} style={styles.jobActionCard}>
                      <View style={styles.jobActionHeader}>
                        <Text style={styles.jobCustomerName}>Customer: {booking.customerName || 'Rahul Verma'}</Text>
                        <Text style={styles.jobPrice}>₹{booking.totalPrice}</Text>
                      </View>
                      <Text style={styles.jobSubText}>{booking.category} Assistance • {booking.hours} hrs • {booking.date} ({booking.time})</Text>
                      <Text style={styles.jobSubText}>📍 {booking.serviceLocation || 'Downtown Area'}</Text>
                      
                      <View style={styles.jobBtnRow}>
                        {booking.status === 'Pending' && (
                          <>
                            <TouchableOpacity
                              style={[styles.jobActionBtn, styles.acceptBtn]}
                              onPress={() => {
                                handleUpdateBookingStatus(booking.id, 'Accepted');
                                Alert.alert('Job Accepted! 🤝', 'You have confirmed this service request.');
                              }}
                            >
                              <Text style={styles.acceptBtnText}>Accept Job</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                              style={[styles.jobActionBtn, { backgroundColor: '#EF4444' }]}
                              onPress={() => handleDeclineJob(booking.id)}
                            >
                              <Text style={styles.acceptBtnText}>Decline</Text>
                            </TouchableOpacity>
                          </>
                        )}
                        {booking.status === 'Accepted' && (
                          <TouchableOpacity
                            style={[styles.jobActionBtn, { backgroundColor: '#3B82F6', flex: 1 }]}
                            onPress={() => openOtpModal(booking, 'start')}
                          >
                            <Ionicons name="key-outline" size={15} color="#FFF" style={{ marginRight: 4 }} />
                            <Text style={styles.acceptBtnText}>Enter Arrival OTP (OTP 1) to Start</Text>
                          </TouchableOpacity>
                        )}
                        {booking.status === 'Active' && (
                          <TouchableOpacity
                            style={[styles.jobActionBtn, { backgroundColor: '#10B981', flex: 1 }]}
                            onPress={() => openOtpModal(booking, 'end')}
                          >
                            <Ionicons name="checkmark-done-circle-outline" size={15} color="#FFF" style={{ marginRight: 4 }} />
                            <Text style={styles.acceptBtnText}>Enter Completion OTP (OTP 2) & Payout</Text>
                          </TouchableOpacity>
                        )}
                        {booking.status === 'Completed' && (
                          <View style={[styles.statusBadge, styles.statusApproved]}>
                            <Text style={styles.statusText}>Completed • Paid ₹{booking.totalPrice}</Text>
                          </View>
                        )}
                      </View>
                    </View>
                  ))}
                </View>
              )}

              {/* ADMIN HOME */}
              {role === 'admin' && (
                <View>
                  <View style={styles.adminEmergencyCard}>
                    <View style={styles.adminEmergencyHeader}>
                      <Ionicons name="nuclear" size={24} color="#EF4444" />
                      <Text style={styles.adminEmergencyTitle}>Emergency Dispatch Monitor</Text>
                    </View>
                    <Text style={styles.adminEmergencySub}>
                      {adminStats?.activeSOSCount > 0
                        ? `${adminStats.activeSOSCount} ACTIVE SOS ALERT(S) REQUIRE IMMEDIATE DISPATCH!`
                        : 'All clear — live platform safety beacons & KYC compliance active.'}
                    </Text>
                  </View>

                  <View style={styles.metricsGrid}>
                    <View style={styles.metricItem}>
                      <Text style={styles.metricLabel}>Bookings</Text>
                      <Text style={styles.metricValue}>{adminStats?.totalBookings ?? bookings.length}</Text>
                    </View>
                    <View style={styles.metricItem}>
                      <Text style={styles.metricLabel}>Active SOS</Text>
                      <Text style={[styles.metricValue, { color: (adminStats?.activeSOSCount || 0) > 0 ? '#EF4444' : '#10B981' }]}>
                        {adminStats?.activeSOSCount ?? 0}
                      </Text>
                    </View>
                    <View style={styles.metricItem}>
                      <Text style={styles.metricLabel}>Pending KYC</Text>
                      <Text style={[styles.metricValue, { color: (adminStats?.pendingKYCCount || 0) > 0 ? '#F59E0B' : '#10B981' }]}>
                        {adminStats?.pendingKYCCount ?? 0}
                      </Text>
                    </View>
                    <View style={styles.metricItem}>
                      <Text style={styles.metricLabel}>Volume</Text>
                      <Text style={styles.metricValue}>₹{adminStats?.revenue ?? bookings.reduce((sum, b) => sum + (b.totalPrice || 0), 0)}</Text>
                    </View>
                  </View>

                  {/* ACTIVE SOS ALERTS QUEUE */}
                  <Text style={styles.sectionTitle}>🚨 Active SOS Alerts ({adminStats?.activeSOSList?.length || 0})</Text>
                  {(adminStats?.activeSOSList || []).length === 0 ? (
                    <View style={styles.adminEmptyCard}>
                      <Text style={styles.adminEmptyText}>No active SOS alerts right now.</Text>
                    </View>
                  ) : (
                    adminStats.activeSOSList.map((alert) => (
                      <View key={alert.id} style={[styles.jobActionCard, { borderColor: '#EF4444' }]}>
                        <View style={styles.jobActionHeader}>
                          <Text style={[styles.jobCustomerName, { color: '#EF4444' }]}>
                            SOS: {alert.customerName} (Worker: {alert.workerName})
                          </Text>
                          <Text style={{ fontSize: 10, color: '#EF4444', fontWeight: '800' }}>{alert.status}</Text>
                        </View>
                        <Text style={styles.jobSubText}>{alert.details}</Text>
                        {alert.location?.latitude && (
                          <Text style={styles.jobSubText}>
                            📍 GPS: {Number(alert.location.latitude).toFixed(4)}, {Number(alert.location.longitude).toFixed(4)}
                          </Text>
                        )}
                        <View style={styles.jobBtnRow}>
                          <TouchableOpacity
                            style={[styles.jobActionBtn, { backgroundColor: '#10B981', flex: 1 }]}
                            onPress={() => handleAdminResolveAlert(alert.id)}
                          >
                            <Text style={styles.acceptBtnText}>Mark Alert Resolved</Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    ))
                  )}

                  {/* PENDING KYC VERIFICATION QUEUE */}
                  <Text style={[styles.sectionTitle, { marginTop: 12 }]}>
                    🪪 Pending Worker KYC Reviews ({adminStats?.pendingKYCList?.length || 0})
                  </Text>
                  {(adminStats?.pendingKYCList || []).length === 0 ? (
                    <View style={styles.adminEmptyCard}>
                      <Text style={styles.adminEmptyText}>All workers have completed KYC review.</Text>
                    </View>
                  ) : (
                    adminStats.pendingKYCList.map((w) => (
                      <View key={w.id} style={styles.jobActionCard}>
                        <View style={styles.jobActionHeader}>
                          <Text style={styles.jobCustomerName}>{w.name} ({w.category})</Text>
                          <Text style={styles.jobPrice}>₹{w.price}/hr</Text>
                        </View>
                        <Text style={styles.jobSubText}>
                          Aadhaar: {w.kycDocs?.aadhaar || 'N/A'} • PAN: {w.kycDocs?.pan || 'N/A'}
                        </Text>
                        <Text style={styles.jobSubText}>Location: {w.location} • Exp: {w.experience}</Text>
                        <View style={styles.jobBtnRow}>
                          <TouchableOpacity
                            style={[styles.jobActionBtn, styles.acceptBtn]}
                            onPress={() => handleAdminKycAction(w.id, 'approve')}
                          >
                            <Text style={styles.acceptBtnText}>Approve KYC</Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={[styles.jobActionBtn, { backgroundColor: '#EF4444', flex: 1 }]}
                            onPress={() => handleAdminKycAction(w.id, 'reject')}
                          >
                            <Text style={styles.acceptBtnText}>Reject</Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    ))
                  )}

                  {/* OPEN SAFETY INCIDENTS QUEUE */}
                  <Text style={[styles.sectionTitle, { marginTop: 12 }]}>
                    📋 Open Safety Incidents ({adminStats?.incidentsList?.length || 0})
                  </Text>
                  {(adminStats?.incidentsList || []).length === 0 ? (
                    <View style={styles.adminEmptyCard}>
                      <Text style={styles.adminEmptyText}>No open compliance incidents.</Text>
                    </View>
                  ) : (
                    adminStats.incidentsList.map((inc) => (
                      <View key={inc.id} style={styles.jobActionCard}>
                        <View style={styles.jobActionHeader}>
                          <Text style={styles.jobCustomerName}>Booking #{inc.bookingId || 'N/A'} • {inc.customerName}</Text>
                          <Text style={{ fontSize: 10, color: '#F59E0B', fontWeight: '800' }}>{inc.status}</Text>
                        </View>
                        <Text style={styles.jobSubText}>Worker: {inc.workerName}</Text>
                        <Text style={styles.jobSubText}>{inc.description}</Text>
                        <View style={styles.jobBtnRow}>
                          <TouchableOpacity
                            style={[styles.jobActionBtn, { backgroundColor: '#3B82F6', flex: 1 }]}
                            onPress={() => handleAdminResolveIncident(inc.id)}
                          >
                            <Text style={styles.acceptBtnText}>Resolve Incident</Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    ))
                  )}
                </View>
              )}
            </ScrollView>
          )}

          {/* TAB 2: BOOKINGS / JOBS */}
          {activeTab === 'bookings' && (
            <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
              <View style={styles.tabSectionHeader}>
                <Text style={styles.tabSectionTitle}>
                  {role === 'worker' ? 'Assigned Service Jobs' : 'Your Bookings & Services'}
                </Text>
                <Text style={styles.tabSectionSub}>Real-time lifecycle & status tracker</Text>
              </View>

              {/* Bookings Filter Pills */}
              <View style={styles.filterPillsRow}>
                {['All', 'Active', 'Completed'].map((pill) => (
                  <TouchableOpacity
                    key={pill}
                    style={[styles.filterPill, bookingsFilter === pill && styles.activeFilterPill]}
                    onPress={() => setBookingsFilter(pill)}
                  >
                    <Text style={[styles.filterPillText, bookingsFilter === pill && styles.activeFilterPillText]}>
                      {pill}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              {displayedBookings.length === 0 ? (
                <View style={styles.emptyState}>
                  <Ionicons name="calendar-outline" size={48} color={theme.textSecondary} />
                  <Text style={styles.emptyStateTitle}>No Bookings Found</Text>
                  <Text style={styles.emptyStateSub}>
                    {role === 'worker' ? 'New customer requests will show here.' : 'Book a verified professional from the Home tab.'}
                  </Text>
                </View>
              ) : (
                displayedBookings.map((b) => (
                  <View key={b.id} style={styles.bookingCard}>
                    <View style={styles.bookingHeader}>
                      <View>
                        <Text style={styles.bookingTitle}>
                          {role === 'worker' ? `Customer: ${b.customerName || 'Rahul'}` : `Worker: ${b.workerName}`}
                        </Text>
                        <Text style={styles.bookingCategory}>{b.category} • {b.date} at {b.time}</Text>
                      </View>
                      <View style={[
                        styles.statusBadge,
                        b.status === 'Completed' ? styles.statusApproved : (b.status === 'Pending' ? styles.statusPending : styles.statusActive)
                      ]}>
                        <Text style={styles.statusText}>{b.status}</Text>
                      </View>
                    </View>

                    <Text style={styles.bookingLocation}><Ionicons name="location" size={13} color="#10B981" /> {b.serviceLocation || 'Downtown'}</Text>

                    {/* DUAL OTP DISPLAY FOR CUSTOMER */}
                    {role === 'customer' && (b.status === 'Accepted' || b.status === 'Pending') && (
                      <View style={styles.customerOtpBanner}>
                        <View style={styles.otpBannerHeader}>
                          <Ionicons name="key" size={14} color="#3B82F6" />
                          <Text style={styles.otpBannerTitle}>ARRIVAL OTP (OTP 1)</Text>
                        </View>
                        <Text style={styles.otpBannerCode}>{b.startOtp || '4821'}</Text>
                        <Text style={styles.otpBannerSub}>Share this 4-digit code with {b.workerName} when they arrive at your location to begin work.</Text>
                      </View>
                    )}

                    {role === 'customer' && b.status === 'Active' && (
                      <View style={[styles.customerOtpBanner, { backgroundColor: '#ECFDF5', borderColor: '#10B981' }]}>
                        <View style={styles.otpBannerHeader}>
                          <Ionicons name="shield-checkmark" size={14} color="#10B981" />
                          <Text style={[styles.otpBannerTitle, { color: '#065F46' }]}>COMPLETION OTP (OTP 2)</Text>
                        </View>
                        <Text style={[styles.otpBannerCode, { color: '#047857' }]}>{b.endOtp || '8394'}</Text>
                        <Text style={[styles.otpBannerSub, { color: '#065F46' }]}>Share ONLY after inspecting that the service is completed to release payment.</Text>
                      </View>
                    )}

                    {/* WORKER OTP ENTRY ACTIONS */}
                    {role === 'worker' && b.status === 'Accepted' && (
                      <TouchableOpacity
                        style={[styles.workerOtpBtn, { backgroundColor: '#3B82F6' }]}
                        onPress={() => openOtpModal(b, 'start')}
                      >
                        <Ionicons name="key-outline" size={16} color="#FFF" />
                        <Text style={styles.workerOtpBtnText}>Enter Arrival OTP (OTP 1) from Customer</Text>
                      </TouchableOpacity>
                    )}

                    {role === 'worker' && b.status === 'Active' && (
                      <TouchableOpacity
                        style={[styles.workerOtpBtn, { backgroundColor: '#10B981' }]}
                        onPress={() => openOtpModal(b, 'end')}
                      >
                        <Ionicons name="checkmark-done-circle-outline" size={16} color="#FFF" />
                        <Text style={styles.workerOtpBtnText}>Enter Completion OTP (OTP 2) & Release Payout</Text>
                      </TouchableOpacity>
                    )}
                    
                    <View style={styles.bookingFooter}>
                      <Text style={styles.bookingTotal}>Total: ₹{b.totalPrice} ({b.hours} hrs)</Text>
                      <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                        {role === 'customer' && (b.status === 'Pending' || b.status === 'Accepted') && (
                          <TouchableOpacity
                            style={[styles.trackMapBtn, { backgroundColor: '#EF4444' }]}
                            onPress={() => handleCancelBooking(b.id)}
                          >
                            <Ionicons name="close-circle-outline" size={14} color="#FFF" />
                            <Text style={styles.trackMapBtnText}>Cancel</Text>
                          </TouchableOpacity>
                        )}
                        <TouchableOpacity
                          style={[styles.trackMapBtn, { backgroundColor: '#4F46E5' }]}
                          onPress={() => router.push(`/booking-detail?id=${b.id}`)}
                        >
                          <Ionicons name="chatbubbles-outline" size={14} color="#FFF" />
                          <Text style={styles.trackMapBtnText}>Details & Chat</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.trackMapBtn}
                          onPress={() => setActiveTab('map')}
                        >
                          <Ionicons name="navigate-outline" size={14} color="#FFF" />
                          <Text style={styles.trackMapBtnText}>Map</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  </View>
                ))
              )}
            </ScrollView>
          )}

          {/* TAB 3: LIVE MAP (MAPTILER) */}
          {activeTab === 'map' && (
            <View style={{ flex: 1, padding: 14 }}>
              {/* Location Permission & Coordinates Banner */}
              <View style={styles.locationHeaderCard}>
                <View style={styles.locationLeft}>
                  <Ionicons name="location-sharp" size={20} color="#10B981" />
                  <View>
                    <Text style={styles.locationTitle}>MapTiler Safety Radar Active</Text>
                    <Text style={styles.locationCoords}>
                      GPS: {userCoords.latitude.toFixed(4)}, {userCoords.longitude.toFixed(4)} • High Precision
                    </Text>
                  </View>
                </View>
                <TouchableOpacity style={styles.refreshLocBtn} onPress={requestUserLocation}>
                  {isLocating ? <ActivityIndicator size="small" color="#10B981" /> : <Ionicons name="refresh" size={16} color="#10B981" />}
                </TouchableOpacity>
              </View>

              {/* MapTiler Leaflet Map Component */}
              <View style={styles.mapWrapper}>
                {(() => {
                  const activeMapBooking = roleBookings.find(b => b.status === 'Active' || b.status === 'Accepted') || roleBookings[0];
                  const liveWorkerLoc = activeMapBooking?.workerLocation || {
                    latitude: userCoords.latitude + 0.008,
                    longitude: userCoords.longitude + 0.009,
                    label: 'Dispatch Hub'
                  };
                  return (
                    <MapTilerView
                      customerLocation={{ ...userCoords, label: userProfile.name ? `${userProfile.name}'s Location` : 'Your Location' }}
                      workerLocation={{ ...liveWorkerLoc, label: liveWorkerLoc.label || 'Live Worker GPS' }}
                      workerOrigin={{ latitude: userCoords.latitude + 0.015, longitude: userCoords.longitude + 0.016, name: 'SafeNest Dispatch Hub' }}
                      workerName={currentWorker?.name || (activeMapBooking?.workerName || "Priya Sharma")}
                      customerName={userProfile.name || "Customer Beacon"}
                      serviceCategory={currentWorker?.category || (activeMapBooking?.category || "Cook / Domestic Helper")}
                      isServiceActive={activeMapBooking?.status === 'Active'}
                      themeMode={isDarkMode ? 'dark' : 'light'}
                    />
                  );
                })()}
              </View>

              {/* Map Controls */}
              <View style={styles.mapQuickBar}>
                <TouchableOpacity style={[styles.mapActionBtn, { backgroundColor: '#EF4444' }]} onPress={handleSOS}>
                  <Ionicons name="alert-circle" size={16} color="#FFF" />
                  <Text style={styles.mapActionBtnText}>Trigger Siren</Text>
                </TouchableOpacity>

                <TouchableOpacity style={[styles.mapActionBtn, { backgroundColor: '#10B981' }]} onPress={() => Alert.alert("SafeWalk Radar", "Auto-monitoring path to customer residence.")}>
                  <Ionicons name="shield-checkmark" size={16} color="#FFF" />
                  <Text style={styles.mapActionBtnText}>SafeWalk Active</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          {/* TAB 4: SETTINGS & PROFILE */}
          {activeTab === 'settings' && (
            <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
              {/* Profile Card */}
              <View style={styles.settingsProfileCard}>
                <View style={styles.settingsAvatar}>
                  <Text style={styles.avatarInitial}>
                    {(userProfile.name || session?.user?.email || 'U')[0].toUpperCase()}
                  </Text>
                </View>
                <View style={styles.settingsUserText}>
                  <Text style={styles.settingsUserName}>{userProfile.name || 'SafeNest User'}</Text>
                  <Text style={styles.settingsUserEmail}>{session?.user?.email || 'user@test.com'}</Text>
                  <View style={[styles.statusBadge, styles.statusApproved, { marginTop: 4, alignSelf: 'flex-start' }]}>
                    <Text style={styles.statusText}>{role.toUpperCase()} ACCOUNT</Text>
                  </View>
                </View>
              </View>

              {/* Wallet Section */}
              <Text style={styles.settingsSectionTitle}>SafeNest In-App Wallet</Text>
              <View style={styles.walletBox}>
                <View style={styles.walletBalanceRow}>
                  <View>
                    <Text style={styles.walletBoxLabel}>Current Balance</Text>
                    <Text style={styles.walletBoxVal}>₹{userProfile.walletBalance || 0}</Text>
                  </View>
                  <Ionicons name="card" size={32} color="#10B981" />
                </View>

                <Text style={styles.quickTopUpLabel}>⚡ Instant 1-Tap Top-Up</Text>
                <View style={styles.topUpRow}>
                  {[500, 1000, 2000].map((amt) => (
                    <TouchableOpacity
                      key={amt}
                      style={styles.topUpBtn}
                      onPress={() => handleTopUpWallet(amt)}
                    >
                      <Text style={styles.topUpBtnText}>+ ₹{amt}</Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <TouchableOpacity
                  style={[styles.workerOtpBtn, { backgroundColor: '#4F46E5', marginTop: 12 }]}
                  onPress={() => router.push('/wallet')}
                >
                  <Ionicons name="receipt-outline" size={16} color="#FFF" />
                  <Text style={styles.workerOtpBtnText}>Full Wallet, Razorpay & Invoices →</Text>
                </TouchableOpacity>
              </View>

              {/* Emergency Contacts Manager */}
              <Text style={styles.settingsSectionTitle}>Emergency Contacts (SOS Radar)</Text>
              <View style={styles.settingsCard}>
                {(userProfile.emergencyContacts || ['+191191191']).map((contact, idx) => (
                  <View key={idx} style={styles.contactItemRow}>
                    <Ionicons name="call" size={16} color="#EF4444" />
                    <Text style={styles.contactItemText}>{contact}</Text>
                    <Text style={styles.contactItemBadge}>Active Dispatch</Text>
                    {contact !== '+191191191' && (
                      <TouchableOpacity onPress={() => handleRemoveEmergencyContact(contact)} style={{ marginLeft: 8 }}>
                        <Ionicons name="trash-outline" size={16} color="#EF4444" />
                      </TouchableOpacity>
                    )}
                  </View>
                ))}

                <View style={styles.addContactRow}>
                  <TextInput
                    style={styles.addContactInput}
                    placeholder="+91 / +1 Emergency Phone"
                    placeholderTextColor="#64748B"
                    value={newEmergencyPhone}
                    onChangeText={setNewEmergencyPhone}
                    keyboardType="phone-pad"
                  />
                  <TouchableOpacity style={styles.addContactBtn} onPress={handleAddEmergencyContact}>
                    <Text style={styles.addContactBtnText}>Add</Text>
                  </TouchableOpacity>
                </View>
              </View>

              {/* Security Preferences */}
              <Text style={styles.settingsSectionTitle}>Security & Tracking Preferences</Text>
              <View style={styles.settingsCard}>
                <View style={styles.prefRow}>
                  <View>
                    <Text style={styles.prefTitle}>High Accuracy MapTiler GPS</Text>
                    <Text style={styles.prefSub}>Frequent live position updates</Text>
                  </View>
                  <Switch value={highAccuracyGps} onValueChange={setHighAccuracyGps} trackColor={{ false: "#767577", true: "#10B981" }} />
                </View>

                <View style={styles.prefRow}>
                  <View>
                    <Text style={styles.prefTitle}>Biometric Arrival Lock</Text>
                    <Text style={styles.prefSub}>Require Face ID before starting</Text>
                  </View>
                  <Switch value={biometricLock} onValueChange={setBiometricLock} trackColor={{ false: "#767577", true: "#10B981" }} />
                </View>
              </View>

              {/* Logout Button */}
              <TouchableOpacity
                style={styles.logoutButton}
                onPress={async () => {
                  await customAuth.signOut();
                  router.replace('/login');
                }}
              >
                <Ionicons name="log-out-outline" size={18} color="#EF4444" />
                <Text style={styles.logoutButtonText}>Sign Out of SafeNest</Text>
              </TouchableOpacity>
            </ScrollView>
          )}
        </View>
      )}

      {/* 4 BOTTOM TABS NAVIGATION BAR */}
      <View style={styles.bottomTabBar}>
        <TouchableOpacity
          style={[styles.tabItem, activeTab === 'home' && styles.activeTabItem]}
          onPress={() => setActiveTab('home')}
        >
          <Ionicons name={activeTab === 'home' ? "home" : "home-outline"} size={22} color={activeTab === 'home' ? "#10B981" : theme.textSecondary} />
          <Text style={[styles.tabLabel, activeTab === 'home' && styles.activeTabLabel]}>Home</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabItem, activeTab === 'bookings' && styles.activeTabItem]}
          onPress={() => setActiveTab('bookings')}
        >
          <Ionicons name={activeTab === 'bookings' ? "calendar" : "calendar-outline"} size={22} color={activeTab === 'bookings' ? "#10B981" : theme.textSecondary} />
          <Text style={[styles.tabLabel, activeTab === 'bookings' && styles.activeTabLabel]}>
            {role === 'worker' ? 'Jobs' : 'Bookings'}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabItem, activeTab === 'map' && styles.activeTabItem]}
          onPress={() => {
            setActiveTab('map');
            requestUserLocation();
          }}
        >
          <Ionicons name={activeTab === 'map' ? "map" : "map-outline"} size={22} color={activeTab === 'map' ? "#10B981" : theme.textSecondary} />
          <Text style={[styles.tabLabel, activeTab === 'map' && styles.activeTabLabel]}>Live Map</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabItem, activeTab === 'settings' && styles.activeTabItem]}
          onPress={() => setActiveTab('settings')}
        >
          <Ionicons name={activeTab === 'settings' ? "settings" : "settings-outline"} size={22} color={activeTab === 'settings' ? "#10B981" : theme.textSecondary} />
          <Text style={[styles.tabLabel, activeTab === 'settings' && styles.activeTabLabel]}>Settings</Text>
        </TouchableOpacity>
      </View>

      {/* WORKER PROFILE DETAIL & REVIEWS MODAL */}
      <Modal visible={workerDetailModalVisible} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Verified Pro Profile</Text>
              <TouchableOpacity onPress={() => setWorkerDetailModalVisible(false)}>
                <Ionicons name="close" size={24} color={theme.text} />
              </TouchableOpacity>
            </View>

            {workerDetailData && (
              <ScrollView showsVerticalScrollIndicator={false}>
                <View style={styles.modalWorkerRow}>
                  <Image
                    source={{ uri: workerDetailData.kycDocs?.photo || 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=150' }}
                    style={styles.modalAvatar}
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.modalWorkerName}>{workerDetailData.name}</Text>
                    <Text style={styles.modalWorkerCat}>
                      {workerDetailData.category} • {workerDetailData.location} • ₹{workerDetailData.price}/hr
                    </Text>
                    <Text style={{ fontSize: 11, color: '#10B981', fontWeight: '700', marginTop: 2 }}>
                      KYC: {workerDetailData.kycStatus || 'Approved'} • Safety {workerDetailData.safetyScore || 98}% • Trust {workerDetailData.trustScore || 95}%
                    </Text>
                  </View>
                </View>

                <View style={[styles.settingsCard, { marginBottom: 12 }]}>
                  <Text style={styles.prefTitle}>Experience & Languages</Text>
                  <Text style={styles.prefSub}>Experience: {workerDetailData.experience || '3+ years'}</Text>
                  <Text style={styles.prefSub}>
                    Languages: {Array.isArray(workerDetailData.languages) ? workerDetailData.languages.join(', ') : 'English, Hindi'}
                  </Text>
                  <Text style={styles.prefSub}>
                    Verified IDs: Aadhaar ({workerDetailData.kycDocs?.aadhaar || 'Verified'}) • PAN ({workerDetailData.kycDocs?.pan || 'Verified'})
                  </Text>
                </View>

                <Text style={styles.inputHeading}>Customer Reviews</Text>
                {loadingWorkerDetail ? (
                  <ActivityIndicator size="small" color={theme.primary} style={{ marginVertical: 12 }} />
                ) : (workerDetailData.reviews || []).length === 0 ? (
                  <Text style={styles.prefSub}>No written reviews yet. Rated {workerDetailData.rating || 4.9}★ overall.</Text>
                ) : (
                  workerDetailData.reviews.map((rev, idx) => (
                    <View key={idx} style={[styles.settingsCard, { marginBottom: 8 }]}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                        <Text style={styles.prefTitle}>{rev.customerName}</Text>
                        <Text style={{ fontSize: 12, fontWeight: '800', color: '#F59E0B' }}>{rev.rating}★</Text>
                      </View>
                      {rev.comment ? <Text style={styles.prefSub}>{rev.comment}</Text> : null}
                    </View>
                  ))
                )}

                <TouchableOpacity
                  style={styles.confirmBookButton}
                  onPress={() => {
                    setWorkerDetailModalVisible(false);
                    setSelectedWorker(workerDetailData);
                    setBookingModalVisible(true);
                  }}
                >
                  <Text style={styles.confirmBookButtonText}>Book {workerDetailData.name}</Text>
                </TouchableOpacity>
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      {/* BOOKING MODAL */}
      <Modal visible={bookingModalVisible} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Book Verified Pro</Text>
              <TouchableOpacity onPress={() => setBookingModalVisible(false)}>
                <Ionicons name="close" size={24} color={theme.text} />
              </TouchableOpacity>
            </View>

            {selectedWorker && (
              <ScrollView showsVerticalScrollIndicator={false}>
                <View style={styles.modalWorkerRow}>
                  <Image source={{ uri: selectedWorker.kycDocs?.photo || 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=150' }} style={styles.modalAvatar} />
                  <View>
                    <Text style={styles.modalWorkerName}>{selectedWorker.name}</Text>
                    <Text style={styles.modalWorkerCat}>{selectedWorker.category} • ₹{selectedWorker.price}/hr</Text>
                  </View>
                </View>

                <Text style={styles.inputHeading}>Service Location</Text>
                <TextInput
                  style={styles.modalTextInput}
                  value={bookingLocation}
                  onChangeText={setBookingLocation}
                  placeholder="Enter service address"
                />

                <Text style={styles.inputHeading}>Schedule Date</Text>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  {['Today', 'Tomorrow'].map((dOpt) => (
                    <TouchableOpacity
                      key={dOpt}
                      style={[
                        styles.slotChip,
                        bookingDateOption === dOpt && styles.slotChipActive
                      ]}
                      onPress={() => setBookingDateOption(dOpt)}
                    >
                      <Text style={[styles.slotChipText, bookingDateOption === dOpt && styles.slotChipTextActive]}>
                        {dOpt}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <Text style={styles.inputHeading}>Arrival Time Slot</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                  {['09:00 AM', '12:00 PM', '04:00 PM', '07:00 PM'].map((tOpt) => (
                    <TouchableOpacity
                      key={tOpt}
                      style={[
                        styles.slotChip,
                        bookingTime === tOpt && styles.slotChipActive
                      ]}
                      onPress={() => setBookingTime(tOpt)}
                    >
                      <Text style={[styles.slotChipText, bookingTime === tOpt && styles.slotChipTextActive]}>
                        {tOpt}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>

                <Text style={styles.inputHeading}>Duration (Hours)</Text>
                <View style={styles.hourSelector}>
                  <TouchableOpacity onPress={() => setBookingHours(Math.max(1, bookingHours - 1))} style={styles.hourBtn}>
                    <Ionicons name="remove" size={18} color="#0F172A" />
                  </TouchableOpacity>
                  <Text style={styles.hourValueText}>{bookingHours} hours</Text>
                  <TouchableOpacity onPress={() => setBookingHours(bookingHours + 1)} style={styles.hourBtn}>
                    <Ionicons name="add" size={18} color="#0F172A" />
                  </TouchableOpacity>
                </View>

                <View style={styles.priceRow}>
                  <Text style={styles.priceLabel}>Estimated Total</Text>
                  <Text style={styles.priceTotal}>₹{selectedWorker.price * bookingHours}</Text>
                </View>

                <TouchableOpacity
                  style={styles.confirmBookButton}
                  onPress={handleCreateBooking}
                  disabled={isSubmittingBooking}
                >
                  {isSubmittingBooking ? (
                    <ActivityIndicator color="#FFF" />
                  ) : (
                    <Text style={styles.confirmBookButtonText}>Confirm & Book Helper</Text>
                  )}
                </TouchableOpacity>
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      {/* KYC / WORKER PROFILE EDIT MODAL */}
      <Modal visible={kycFormVisible} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Worker Profile & KYC</Text>
              <TouchableOpacity onPress={() => setKycFormVisible(false)}>
                <Ionicons name="close" size={24} color={theme.text} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              <Text style={styles.inputHeading}>Full Name</Text>
              <TextInput style={styles.modalTextInput} value={workerName} onChangeText={setWorkerName} placeholder="Your name" />

              <Text style={styles.inputHeading}>Service Category</Text>
              <TextInput style={styles.modalTextInput} value={workerCategory} onChangeText={setWorkerCategory} placeholder="Cook / Cleaner / Driver" />

              <Text style={styles.inputHeading}>Hourly Price (₹)</Text>
              <TextInput style={styles.modalTextInput} value={workerPrice} onChangeText={setWorkerPrice} keyboardType="numeric" />

              <Text style={styles.inputHeading}>Aadhaar Card Number</Text>
              <TextInput style={styles.modalTextInput} value={workerAadhaar} onChangeText={setWorkerAadhaar} placeholder="XXXX-XXXX-XXXX" />

              <Text style={styles.inputHeading}>PAN Number</Text>
              <TextInput style={styles.modalTextInput} value={workerPan} onChangeText={setWorkerPan} placeholder="ABCDE1234F" />

              <TouchableOpacity style={styles.confirmBookButton} onPress={handleRegisterWorker}>
                <Text style={styles.confirmBookButtonText}>Save Worker Profile</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* DUAL OTP VERIFICATION MODAL FOR WORKER */}
      <Modal visible={otpModalVisible} animationType="fade" transparent>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalSheet, { paddingBottom: 32 }]}>
            <View style={styles.modalHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Ionicons
                  name={otpType === 'start' ? 'key-outline' : 'checkmark-done-circle-outline'}
                  size={24}
                  color={otpType === 'start' ? '#3B82F6' : '#10B981'}
                />
                <Text style={styles.modalTitle}>
                  {otpType === 'start' ? 'Arrival OTP Verification (OTP 1)' : 'Completion OTP Verification (OTP 2)'}
                </Text>
              </View>
              <TouchableOpacity onPress={() => setOtpModalVisible(false)}>
                <Ionicons name="close" size={24} color={theme.text} />
              </TouchableOpacity>
            </View>

            <Text style={styles.otpModalDescription}>
              {otpType === 'start' 
                ? `Please request the 4-digit Arrival OTP from ${targetBooking?.customerName || 'the customer'} upon reaching their premises to verify your arrival and begin work.`
                : `Please request the 4-digit Completion OTP from ${targetBooking?.customerName || 'the customer'} after they inspect the finished service to release payment.`
              }
            </Text>

            <Text style={styles.inputHeading}>Enter 4-Digit Customer OTP</Text>
            <TextInput
              style={styles.otpLargeInput}
              placeholder="e.g. 4821"
              placeholderTextColor="#64748B"
              value={inputOtp}
              onChangeText={setInputOtp}
              keyboardType="number-pad"
              maxLength={4}
              autoFocus
            />

            <TouchableOpacity
              style={[
                styles.confirmBookButton,
                { backgroundColor: otpType === 'start' ? '#3B82F6' : '#10B981', marginTop: 18 }
              ]}
              onPress={handleVerifyOtp}
              disabled={isVerifyingOtp}
            >
              {isVerifyingOtp ? (
                <ActivityIndicator color="#FFF" />
              ) : (
                <Text style={styles.confirmBookButtonText}>
                  {otpType === 'start' ? 'Verify & Start Service' : 'Verify & Release Payout'}
                </Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const createStyles = (theme, isDarkMode) => StyleSheet.create({
  container: {
    flex: 1,
  },
  networkStatus: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
    gap: 6,
  },
  online: {
    backgroundColor: '#059669',
  },
  offline: {
    backgroundColor: '#D97706',
  },
  networkStatusText: {
    color: '#FFF',
    fontSize: 11,
    fontWeight: '600',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: isDarkMode ? '#0F172A' : '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: isDarkMode ? '#1E293B' : '#E2E8F0',
  },
  headerLogoContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  logoText: {
    fontSize: 18,
    fontWeight: '800',
    color: theme.text,
    letterSpacing: 1,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  headerIconBtn: {
    padding: 6,
    borderRadius: 8,
    backgroundColor: isDarkMode ? '#1E293B' : '#F1F5F9',
  },
  headerWalletChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: isDarkMode ? '#132A1C' : '#ECFDF5',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
    gap: 4,
    borderWidth: 1,
    borderColor: '#10B981',
  },
  headerWalletText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#10B981',
  },
  activePortalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginHorizontal: 14,
    marginVertical: 8,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  portalCustomer: { backgroundColor: '#1E40AF' },
  portalWorker: { backgroundColor: '#065F46' },
  portalAdmin: { backgroundColor: '#5B21B6' },
  portalLeft: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 },
  portalTextWrap: { flex: 1 },
  portalTitle: { fontSize: 11, fontWeight: '800', color: '#FFFFFF', letterSpacing: 0.5 },
  portalUserEmail: { fontSize: 10, color: '#E2E8F0', opacity: 0.9 },
  switchRoleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    gap: 3,
  },
  switchRoleText: { color: '#FFF', fontSize: 10, fontWeight: '700' },
  scrollContent: {
    padding: 14,
    paddingBottom: 90,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 12,
    fontSize: 13,
    color: theme.textSecondary,
  },
  sosCard: {
    backgroundColor: '#7F1D1D',
    borderRadius: 14,
    padding: 12,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#DC2626',
  },
  sosContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sosTextWrap: { flex: 1 },
  sosTitle: { fontSize: 13, fontWeight: '800', color: '#FEE2E2' },
  sosSubtitle: { fontSize: 11, color: '#FCA5A5', marginTop: 2 },
  sosButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#EF4444',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#EF4444',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.5,
    shadowRadius: 8,
    elevation: 6,
  },
  sosButtonText: { color: '#FFF', fontSize: 10, fontWeight: '900', marginTop: -2 },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: isDarkMode ? '#1E293B' : '#FFFFFF',
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 44,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: isDarkMode ? '#334155' : '#E2E8F0',
  },
  searchIcon: { marginRight: 8 },
  searchInput: { flex: 1, fontSize: 13, color: theme.text },
  sectionTitle: { fontSize: 14, fontWeight: '800', color: theme.text, marginBottom: 8 },
  sectionSub: { fontSize: 11, color: theme.textSecondary },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 10,
    marginBottom: 10,
  },
  categoryScroll: { gap: 8, paddingBottom: 6 },
  categoryCard: {
    alignItems: 'center',
    padding: 10,
    borderRadius: 12,
    backgroundColor: isDarkMode ? '#1E293B' : '#FFFFFF',
    borderWidth: 1,
    borderColor: isDarkMode ? '#334155' : '#E2E8F0',
    minWidth: 70,
  },
  activeCategoryCard: { borderColor: '#4F46E5', backgroundColor: isDarkMode ? '#1E1B4B' : '#EEF2FF' },
  categoryIcon: { width: 36, height: 36, borderRadius: 18, justifyContent: 'center', alignItems: 'center', marginBottom: 4 },
  categoryName: { fontSize: 11, fontWeight: '600', color: theme.textSecondary },
  activeCategoryName: { color: '#4F46E5', fontWeight: '700' },
  workerCard: {
    backgroundColor: isDarkMode ? '#1E293B' : '#FFFFFF',
    borderRadius: 14,
    padding: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: isDarkMode ? '#334155' : '#E2E8F0',
  },
  workerMainInfo: { flexDirection: 'row', alignItems: 'center' },
  workerAvatar: { width: 50, height: 50, borderRadius: 25, marginRight: 12, backgroundColor: '#334155' },
  workerDetails: { flex: 1 },
  workerNameRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  workerName: { fontSize: 14, fontWeight: '700', color: theme.text },
  workerCategory: { fontSize: 12, color: theme.textSecondary, marginTop: 2 },
  scoresRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
  scoreBadge: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  scoreText: { fontSize: 11, color: theme.textSecondary, fontWeight: '600' },
  workerPriceCol: { alignItems: 'flex-end' },
  priceAmount: { fontSize: 16, fontWeight: '800', color: '#10B981' },
  priceUnit: { fontSize: 10, color: theme.textSecondary },
  statusPill: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, marginTop: 4 },
  statusOnline: { backgroundColor: '#D1FAE5' },
  statusBusy: { backgroundColor: '#FEE2E2' },
  statusPillText: { fontSize: 9, fontWeight: '700', color: '#065F46' },
  workerCardActions: { marginTop: 10 },
  bookBtn: {
    backgroundColor: '#4F46E5',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 9,
    borderRadius: 10,
    gap: 6,
  },
  bookBtnDisabled: { backgroundColor: '#64748B' },
  bookBtnText: { color: '#FFF', fontSize: 13, fontWeight: '700' },
  
  // Worker View Styles
  workerDutyCard: {
    backgroundColor: isDarkMode ? '#1E293B' : '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: isDarkMode ? '#334155' : '#E2E8F0',
  },
  workerDutyHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  workerDutyTitle: { fontSize: 15, fontWeight: '800', color: theme.text },
  workerDutySub: { fontSize: 11, color: theme.textSecondary, marginTop: 2 },
  dutyMetricsRow: { flexDirection: 'row', justifyContent: 'space-around', paddingVertical: 10, backgroundColor: isDarkMode ? '#0F172A' : '#F8FAFC', borderRadius: 10 },
  dutyMetric: { alignItems: 'center' },
  dutyMetricLabel: { fontSize: 10, color: theme.textSecondary },
  dutyMetricVal: { fontSize: 14, fontWeight: '800', color: theme.text, marginTop: 2 },
  dutyDivider: { width: 1, backgroundColor: '#CBD5E1' },
  toggleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 12 },
  toggleLabel: { fontSize: 13, fontWeight: '700', color: theme.text },
  toggleSub: { fontSize: 11, color: theme.textSecondary },
  jobActionCard: {
    backgroundColor: isDarkMode ? '#1E293B' : '#FFFFFF',
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: isDarkMode ? '#334155' : '#E2E8F0',
  },
  jobActionHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  jobCustomerName: { fontSize: 14, fontWeight: '700', color: theme.text },
  jobPrice: { fontSize: 14, fontWeight: '800', color: '#10B981' },
  jobSubText: { fontSize: 12, color: theme.textSecondary, marginTop: 2 },
  jobBtnRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  jobActionBtn: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: 8, alignItems: 'center', flexDirection: 'row', justifyContent: 'center' },
  acceptBtn: { backgroundColor: '#10B981', flex: 1 },
  acceptBtnText: { color: '#FFF', fontSize: 12, fontWeight: '700' },

  // OTP Badges & Buttons
  customerOtpBanner: {
    backgroundColor: '#EFF6FF',
    borderRadius: 10,
    padding: 10,
    marginTop: 8,
    borderWidth: 1,
    borderColor: '#3B82F6',
  },
  otpBannerHeader: { flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 2 },
  otpBannerTitle: { fontSize: 11, fontWeight: '800', color: '#1E40AF', letterSpacing: 0.5 },
  otpBannerCode: { fontSize: 24, fontWeight: '900', color: '#1D4ED8', letterSpacing: 4, marginVertical: 2 },
  otpBannerSub: { fontSize: 10, color: '#3B82F6', fontWeight: '500' },
  workerOtpBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 8,
    marginTop: 8,
    gap: 6,
  },
  workerOtpBtnText: { color: '#FFF', fontSize: 12, fontWeight: '700' },
  otpModalDescription: { fontSize: 13, color: theme.textSecondary, marginBottom: 14, lineHeight: 18 },
  otpLargeInput: {
    backgroundColor: isDarkMode ? '#0F172A' : '#F8FAFC',
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#3B82F6',
    paddingVertical: 12,
    textAlign: 'center',
    fontSize: 28,
    fontWeight: '900',
    letterSpacing: 8,
    color: theme.text,
  },

  // Admin View Styles
  adminEmergencyCard: {
    backgroundColor: isDarkMode ? '#1E293B' : '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: isDarkMode ? '#334155' : '#E2E8F0',
  },
  adminEmergencyHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  adminEmergencyTitle: { fontSize: 15, fontWeight: '800', color: '#EF4444' },
  adminEmergencySub: { fontSize: 12, color: theme.textSecondary },
  metricsGrid: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  metricItem: {
    flex: 1,
    backgroundColor: isDarkMode ? '#1E293B' : '#FFFFFF',
    borderRadius: 10,
    padding: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: isDarkMode ? '#334155' : '#E2E8F0',
  },
  metricLabel: { fontSize: 10, color: theme.textSecondary },
  metricValue: { fontSize: 16, fontWeight: '800', color: theme.text, marginTop: 4 },

  // Tab 2 Bookings Styles
  tabSectionHeader: { marginBottom: 12 },
  tabSectionTitle: { fontSize: 18, fontWeight: '800', color: theme.text },
  tabSectionSub: { fontSize: 12, color: theme.textSecondary, marginTop: 2 },
  filterPillsRow: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  filterPill: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: isDarkMode ? '#1E293B' : '#F1F5F9',
  },
  activeFilterPill: { backgroundColor: '#10B981' },
  filterPillText: { fontSize: 12, fontWeight: '600', color: theme.textSecondary },
  activeFilterPillText: { color: '#FFF', fontWeight: '700' },
  bookingCard: {
    backgroundColor: isDarkMode ? '#1E293B' : '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: isDarkMode ? '#334155' : '#E2E8F0',
  },
  bookingHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  bookingTitle: { fontSize: 14, fontWeight: '700', color: theme.text },
  bookingCategory: { fontSize: 12, color: theme.textSecondary, marginTop: 2 },
  bookingLocation: { fontSize: 12, color: theme.textSecondary, marginTop: 8 },
  bookingFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: isDarkMode ? '#334155' : '#F1F5F9',
  },
  bookingTotal: { fontSize: 13, fontWeight: '800', color: '#10B981' },
  trackMapBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#3B82F6',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    gap: 4,
  },
  trackMapBtnText: { color: '#FFF', fontSize: 11, fontWeight: '700' },
  emptyState: { alignItems: 'center', justifyContent: 'center', paddingVertical: 40 },
  emptyStateTitle: { fontSize: 16, fontWeight: '700', color: theme.text, marginTop: 12 },
  emptyStateSub: { fontSize: 12, color: theme.textSecondary, marginTop: 4, textAlign: 'center' },

  // Tab 3 Map Styles
  locationHeaderCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: isDarkMode ? '#1E293B' : '#FFFFFF',
    padding: 10,
    borderRadius: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: isDarkMode ? '#334155' : '#E2E8F0',
  },
  locationLeft: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 },
  locationTitle: { fontSize: 12, fontWeight: '700', color: theme.text },
  locationCoords: { fontSize: 10, color: theme.textSecondary, marginTop: 1 },
  refreshLocBtn: { padding: 6 },
  mapWrapper: {
    flex: 1,
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: isDarkMode ? '#334155' : '#E2E8F0',
  },
  mapQuickBar: { flexDirection: 'row', gap: 8, marginTop: 10 },
  mapActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 10,
    gap: 6,
  },
  mapActionBtnText: { color: '#FFF', fontSize: 12, fontWeight: '700' },

  // Tab 4 Settings Styles
  settingsProfileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: isDarkMode ? '#1E293B' : '#FFFFFF',
    padding: 14,
    borderRadius: 14,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: isDarkMode ? '#334155' : '#E2E8F0',
  },
  settingsAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#4F46E5',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  avatarInitial: { fontSize: 20, fontWeight: '800', color: '#FFF' },
  settingsUserText: { flex: 1 },
  settingsUserName: { fontSize: 15, fontWeight: '700', color: theme.text },
  settingsUserEmail: { fontSize: 12, color: theme.textSecondary },
  settingsSectionTitle: { fontSize: 13, fontWeight: '800', color: theme.text, marginTop: 14, marginBottom: 8, letterSpacing: 0.5 },
  walletBox: {
    backgroundColor: isDarkMode ? '#1E293B' : '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: isDarkMode ? '#334155' : '#E2E8F0',
  },
  walletBalanceRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  walletBoxLabel: { fontSize: 11, color: theme.textSecondary },
  walletBoxVal: { fontSize: 22, fontWeight: '900', color: '#10B981', marginTop: 2 },
  quickTopUpLabel: { fontSize: 11, fontWeight: '700', color: theme.text, marginTop: 12, marginBottom: 8 },
  topUpRow: { flexDirection: 'row', gap: 8 },
  topUpBtn: {
    flex: 1,
    paddingVertical: 8,
    backgroundColor: isDarkMode ? '#0F172A' : '#ECFDF5',
    borderRadius: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#10B981',
  },
  topUpBtnText: { fontSize: 12, fontWeight: '800', color: '#10B981' },
  settingsCard: {
    backgroundColor: isDarkMode ? '#1E293B' : '#FFFFFF',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: isDarkMode ? '#334155' : '#E2E8F0',
  },
  contactItemRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, gap: 8 },
  contactItemText: { flex: 1, fontSize: 13, color: theme.text, fontWeight: '600' },
  contactItemBadge: { fontSize: 10, color: '#10B981', fontWeight: '700' },
  addContactRow: { flexDirection: 'row', gap: 8, marginTop: 8 },
  addContactInput: {
    flex: 1,
    backgroundColor: isDarkMode ? '#0F172A' : '#F8FAFC',
    borderRadius: 8,
    paddingHorizontal: 10,
    fontSize: 12,
    color: theme.text,
    borderWidth: 1,
    borderColor: isDarkMode ? '#334155' : '#E2E8F0',
  },
  addContactBtn: { backgroundColor: '#10B981', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8, justifyContent: 'center' },
  addContactBtnText: { color: '#FFF', fontSize: 12, fontWeight: '700' },
  prefRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 8 },
  prefTitle: { fontSize: 13, fontWeight: '600', color: theme.text },
  prefSub: { fontSize: 11, color: theme.textSecondary, marginTop: 1 },
  logoutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: isDarkMode ? '#2D1515' : '#FEE2E2',
    paddingVertical: 12,
    borderRadius: 12,
    marginTop: 20,
    gap: 8,
  },
  logoutButtonText: { color: '#EF4444', fontSize: 13, fontWeight: '700' },

  // Status badges
  statusBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  statusApproved: { backgroundColor: '#D1FAE5' },
  statusPending: { backgroundColor: '#FEF3C7' },
  statusActive: { backgroundColor: '#DBEAFE' },
  statusText: { fontSize: 10, fontWeight: '800', color: '#065F46' },

  // Bottom Tabs Bar
  bottomTabBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 64,
    flexDirection: 'row',
    backgroundColor: isDarkMode ? '#0F172A' : '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: isDarkMode ? '#1E293B' : '#E2E8F0',
    paddingBottom: 6,
    paddingHorizontal: 10,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  activeTabItem: {
    transform: [{ scale: 1.05 }],
  },
  tabLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: theme.textSecondary,
    marginTop: 2,
  },
  activeTabLabel: {
    color: '#10B981',
    fontWeight: '800',
  },

  // Modals
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: isDarkMode ? '#1E293B' : '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    maxHeight: height * 0.85,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  modalTitle: { fontSize: 17, fontWeight: '800', color: theme.text },
  modalWorkerRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 14 },
  modalAvatar: { width: 44, height: 44, borderRadius: 22 },
  modalWorkerName: { fontSize: 15, fontWeight: '700', color: theme.text },
  modalWorkerCat: { fontSize: 12, color: theme.textSecondary },
  inputHeading: { fontSize: 12, fontWeight: '700', color: theme.text, marginTop: 10, marginBottom: 6 },
  modalTextInput: {
    backgroundColor: isDarkMode ? '#0F172A' : '#F8FAFC',
    borderRadius: 8,
    padding: 10,
    fontSize: 13,
    color: theme.text,
    borderWidth: 1,
    borderColor: isDarkMode ? '#334155' : '#E2E8F0',
  },
  hourSelector: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: isDarkMode ? '#0F172A' : '#F8FAFC',
    borderRadius: 8,
    padding: 6,
    borderWidth: 1,
    borderColor: isDarkMode ? '#334155' : '#E2E8F0',
  },
  hourBtn: { padding: 8 },
  hourValueText: { fontSize: 14, fontWeight: '800', color: theme.text },
  priceRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 14, paddingVertical: 10, borderTopWidth: 1, borderTopColor: '#334155' },
  priceLabel: { fontSize: 13, fontWeight: '600', color: theme.textSecondary },
  priceTotal: { fontSize: 18, fontWeight: '900', color: '#10B981' },
  confirmBookButton: {
    backgroundColor: '#10B981',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 14,
  },
  confirmBookButtonText: { color: '#FFF', fontSize: 14, fontWeight: '800' },
  linkText: { fontSize: 12, fontWeight: '700', color: '#3B82F6' },
  adminEmptyCard: {
    backgroundColor: isDarkMode ? '#1E293B' : '#FFFFFF',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: isDarkMode ? '#334155' : '#E2E8F0',
    marginBottom: 8,
  },
  adminEmptyText: { fontSize: 12, color: theme.textSecondary },
  slotChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: isDarkMode ? '#0F172A' : '#F1F5F9',
    borderWidth: 1,
    borderColor: isDarkMode ? '#334155' : '#CBD5E1',
  },
  slotChipActive: {
    backgroundColor: '#EEF2FF',
    borderColor: '#4F46E5',
  },
  slotChipText: { fontSize: 12, fontWeight: '600', color: theme.textSecondary },
  slotChipTextActive: { color: '#4F46E5', fontWeight: '800' },
});
