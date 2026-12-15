import React, { useState, useEffect, useRef } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Image,
  Alert,
  ActivityIndicator,
  Modal,
  Dimensions,
  Animated
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { Colors } from '@/constants/theme';
import { API_BASE_URL } from '@/constants/api';
import { customAuth } from '@/utils/auth';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import MapTilerView from '@/components/MapTilerView';

const { width } = Dimensions.get('window');

export default function BookingDetailScreen() {
  const { id } = useLocalSearchParams();
  const router = useRouter();
  
  const [booking, setBooking] = useState(null);
  const [loading, setLoading] = useState(true);
  const [chatMessages, setChatMessages] = useState([]);
  const [typedMessage, setTypedMessage] = useState('');
  const [userRole, setUserRole] = useState('customer');
  const [currentUser, setCurrentUser] = useState(null);
  
  // Call simulation state
  const [callModalVisible, setCallModalVisible] = useState(false);
  const [callType, setCallType] = useState('Voice'); // 'Voice' or 'Video'
  const [callStatus, setCallStatus] = useState('Calling...');

  // Incident report modal
  const [incidentModalVisible, setIncidentModalVisible] = useState(false);
  const [incidentText, setIncidentText] = useState('');

  // Map Animation simulation
  const markerAnim = useRef(new Animated.Value(0)).current;

  // Rating state
  const [ratingModalVisible, setRatingModalVisible] = useState(false);
  const [ratingVal, setRatingVal] = useState(5);
  const [commentText, setCommentText] = useState('');

  // Chat scroll ref
  const chatScrollRef = useRef();

  useEffect(() => {
    customAuth.getSession().then(({ data }) => {
      if (data?.session?.user) {
        setCurrentUser(data.session.user);
        setUserRole(data.session.user.role || data.session.user.user_metadata?.role || 'customer');
      }
    });
    fetchBooking();
    // Poll booking & chat every 4 seconds
    const interval = setInterval(() => {
      pollData();
    }, 4000);
    return () => clearInterval(interval);
  }, [id]);

  useEffect(() => {
    // Run simulated marker motion on map when booking is Accepted or Active
    if (booking?.status === 'Accepted' || booking?.status === 'Active') {
      Animated.loop(
        Animated.sequence([
          Animated.timing(markerAnim, {
            toValue: 1,
            duration: 15000,
            useNativeDriver: false
          }),
          Animated.timing(markerAnim, {
            toValue: 0,
            duration: 0,
            useNativeDriver: false
          })
        ])
      ).start();
    }
  }, [booking?.status]);

  const fetchBooking = async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/bookings`);
      if (response.ok) {
        const bookingsList = await response.json();
        const found = bookingsList.find(b => b.id === id);
        if (found) {
          setBooking(found);
          setChatMessages(found.chatMessages || []);
        }
      } else {
        throw new Error();
      }
    } catch (e) {
      // Fallback
      const stored = await AsyncStorage.getItem('safenest_db');
      if (stored) {
        const db = JSON.parse(stored);
        const found = db.bookings.find(b => b.id === id);
        if (found) {
          setBooking(found);
          setChatMessages(found.chatMessages || []);
        }
      }
    } finally {
      setLoading(false);
    }
  };

  const pollData = async () => {
    try {
      const [chatRes, bookingRes] = await Promise.all([
        fetch(`${API_BASE_URL}/chat/${id}`),
        fetch(`${API_BASE_URL}/bookings`)
      ]);
      if (chatRes.ok) {
        const msgs = await chatRes.json();
        setChatMessages(msgs);
      }
      if (bookingRes.ok) {
        const list = await bookingRes.json();
        const found = list.find(b => b.id === id);
        if (found) setBooking(found);
      }
    } catch (e) {
      // Local sync if server offline
      const stored = await AsyncStorage.getItem('safenest_db');
      if (stored) {
        const db = JSON.parse(stored);
        const found = db.bookings.find(b => b.id === id);
        if (found) {
          setBooking(found);
          setChatMessages(found.chatMessages || []);
        }
      }
    }
  };

  const sendMessage = async () => {
    if (!typedMessage.trim()) return;
    const text = typedMessage.trim();
    setTypedMessage('');

    const mySender = userRole === 'worker' ? 'worker' : 'customer';
    const newMsg = {
      sender: mySender,
      text: text,
      timestamp: new Date().toISOString()
    };

    // Optimistic UI
    setChatMessages(prev => [...prev, newMsg]);

    try {
      const response = await fetch(`${API_BASE_URL}/chat/${id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newMsg)
      });
      if (response.ok) {
        pollData();
      } else {
        throw new Error();
      }
    } catch (e) {
      // Offline save
      const stored = await AsyncStorage.getItem('safenest_db');
      if (stored) {
        const db = JSON.parse(stored);
        const bIdx = db.bookings.findIndex(b => b.id === id);
        if (bIdx !== -1) {
          if (!db.bookings[bIdx].chatMessages) db.bookings[bIdx].chatMessages = [];
          db.bookings[bIdx].chatMessages.push(newMsg);
          await AsyncStorage.setItem('safenest_db', JSON.stringify(db));
        }
      }
    }
    setTimeout(() => chatScrollRef.current?.scrollToEnd({ animated: true }), 100);
  };

  const playSiren = async () => {
    try {
      if (typeof Audio === 'undefined' && typeof navigator !== 'undefined') return;
      await setAudioModeAsync({ playsInSilentMode: true });
      const player = createAudioPlayer(require('../../assets/sos-alarm.wav'));
      player.play();
      setTimeout(() => {
        try { player.remove(); } catch {}
      }, 4500);
    } catch (e) {
      // Ignore audio errors on unsupported devices
    }
  };

  const triggerEmergencySOS = async () => {
    Alert.alert(
      "CONFIRM CRITICAL SOS ALARM",
      "This will activate sirens, dispatch SAFENEST emergency support, and send your exact location coordinates to your local emergency contacts.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "CONFIRM SOS",
          style: "destructive",
          onPress: async () => {
            playSiren();
            try {
              const res = await fetch(`${API_BASE_URL}/bookings/${id}/sos`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  customerName: booking?.customerName || currentUser?.name || 'SafeNest User',
                  triggeredBy: userRole,
                  details: `SOS Triggered from Live Tracking Panel by ${userRole}.`
                })
              });
              if (res.ok) {
                const data = await res.json();
                setBooking(data.booking);
              } else {
                throw new Error();
              }
            } catch (e) {
              const stored = await AsyncStorage.getItem('safenest_db');
              if (stored) {
                const db = JSON.parse(stored);
                const bIdx = db.bookings.findIndex(b => b.id === id);
                if (bIdx !== -1) {
                  db.bookings[bIdx].sosTriggered = true;
                  if (!db.alerts) db.alerts = [];
                  db.alerts.unshift({
                    id: 'a_' + Date.now(),
                    bookingId: id,
                    workerName: db.bookings[bIdx].workerName,
                    customerName: booking?.customerName || 'SafeNest User',
                    date: new Date().toISOString(),
                    status: 'Active',
                    details: 'SOS pressed from active booking screen (offline).'
                  });
                  await AsyncStorage.setItem('safenest_db', JSON.stringify(db));
                  setBooking(db.bookings[bIdx]);
                }
              }
            }
            Alert.alert("SOS DISPATCHED", "A security support advisor is calling you immediately. Siren activated.");
          }
        }
      ]
    );
  };

  const handleStartCall = (type) => {
    setCallType(type);
    setCallStatus('Connecting...');
    setCallModalVisible(true);
    setTimeout(() => {
      setCallStatus('Connected (0:01)');
    }, 2000);
  };

  const handleCompleteService = () => {
    setRatingModalVisible(true);
  };

  const submitRating = async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/bookings/${id}/review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rating: ratingVal, comment: commentText })
      });
      if (res.ok) {
        const data = await res.json();
        setBooking(data.booking);
      } else {
        throw new Error();
      }
    } catch (e) {
      const stored = await AsyncStorage.getItem('safenest_db');
      if (stored) {
        const db = JSON.parse(stored);
        const bIdx = db.bookings.findIndex(b => b.id === id);
        if (bIdx !== -1) {
          db.bookings[bIdx].review = { rating: ratingVal, comment: commentText };
          await AsyncStorage.setItem('safenest_db', JSON.stringify(db));
          setBooking(db.bookings[bIdx]);
        }
      }
    }
    setRatingModalVisible(false);
    Alert.alert("Thank you", "Your review has been recorded and worker rating updated.");
  };

  const submitIncidentReport = async () => {
    if (!incidentText.trim()) return;
    try {
      const res = await fetch(`${API_BASE_URL}/incidents`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bookingId: id,
          description: incidentText.trim(),
          reporterName: currentUser?.name || booking?.customerName || 'User',
          reporterRole: userRole
        })
      });
      if (!res.ok) throw new Error();
      Alert.alert("Report Filed", "Our Safety Compliance desk is reviewing this incident and will contact you shortly.");
      setIncidentText('');
      setIncidentModalVisible(false);
    } catch (e) {
      const stored = await AsyncStorage.getItem('safenest_db');
      if (stored) {
        const db = JSON.parse(stored);
        if (!db.incidents) db.incidents = [];
        db.incidents.unshift({
          id: 'i_' + Date.now(),
          bookingId: id,
          description: incidentText,
          status: 'Investigating',
          date: new Date().toISOString()
        });
        await AsyncStorage.setItem('safenest_db', JSON.stringify(db));
      }
      Alert.alert("Report Saved Offline", "Incident saved locally.");
      setIncidentText('');
      setIncidentModalVisible(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.loaderContainer}>
        <ActivityIndicator size="large" color={Colors.light.primary} />
      </View>
    );
  }

  if (!booking) {
    return (
      <View style={styles.loaderContainer}>
        <Text>Booking details not found.</Text>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
          <Text style={{ color: '#FFF' }}>Go Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  // Simulated path coordinates
  const markerX = markerAnim.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [60, 140, 260] // coordinate path in custom vector map
  });

  const markerY = markerAnim.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [80, 120, 150]
  });

  return (
    <SafeAreaView style={styles.container}>
      {/* HEADER */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={24} color={Colors.light.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>SafeConsole Tracking</Text>
        <TouchableOpacity 
          style={[styles.sosTopBtn, booking.sosTriggered && styles.sosFlasher]}
          onPress={triggerEmergencySOS}
        >
          <Text style={styles.sosTopBtnText}>SOS</Text>
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        
        {/* REAL MAPTILER DISPATCH MAP */}
        <View style={styles.mapContainer}>
          <Text style={styles.mapTitle}>Live MapTiler Safety Radar</Text>
          <View style={{ height: 220, borderRadius: 14, overflow: 'hidden', marginTop: 8 }}>
            <MapTilerView
              customerLocation={{ latitude: 12.9716, longitude: 77.5946, label: booking.serviceLocation || 'Your Residence' }}
              workerLocation={{
                latitude: booking.workerLocation?.latitude || 12.9810,
                longitude: booking.workerLocation?.longitude || 77.6100,
                label: `${booking.workerName} (Live)`
              }}
              workerOrigin={{ latitude: 12.9860, longitude: 77.6200, name: 'SafeNest Verified Hub #4' }}
              workerName={booking.workerName}
              customerName={booking.customerName || "Your Home"}
              serviceCategory={booking.category}
              isServiceActive={booking.status === 'Active'}
            />
          </View>
        </View>

        {/* ASSISTANT DETAIL */}
        <View style={styles.workerDetailCard}>
          <View style={styles.workerMeta}>
            <Image source={{ uri: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=150' }} style={styles.workerAvatar} />
            <View>
              <Text style={styles.workerNameText}>{booking.workerName}</Text>
              <Text style={styles.workerCategoryText}>{booking.category} Expert • Verified Badge</Text>
              <View style={styles.trustBadge}>
                <Ionicons name="shield-checkmark" size={12} color="#10B981" />
                <Text style={styles.trustBadgeText}>Platform Vetted & Insured</Text>
              </View>
            </View>
          </View>

          {/* Action Row for Communication */}
          <View style={styles.commsRow}>
            <TouchableOpacity style={styles.commBtn} onPress={() => handleStartCall('Voice')}>
              <Ionicons name="call" size={20} color={Colors.light.primary} />
              <Text style={styles.commBtnText}>Voice Call</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.commBtn} onPress={() => handleStartCall('Video')}>
              <Ionicons name="videocam" size={20} color={Colors.light.primary} />
              <Text style={styles.commBtnText}>Video Chat</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.commBtn, styles.reportBtn]} onPress={() => setIncidentModalVisible(true)}>
              <Ionicons name="alert-circle-outline" size={20} color="#EF4444" />
              <Text style={[styles.commBtnText, { color: '#EF4444' }]}>Report</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* DUAL OTP LIFECYCLE FOR CUSTOMER */}
        {userRole !== 'worker' && (booking.status === 'Accepted' || booking.status === 'Pending') && (
          <View style={styles.pinCard}>
            <Ionicons name="key" size={26} color="#3B82F6" />
            <View style={styles.pinDetails}>
              <Text style={[styles.pinTitle, { color: '#1E40AF' }]}>Arrival & Start OTP (OTP 1)</Text>
              <Text style={styles.pinSub}>Provide this 4-digit code to {booking.workerName} upon arrival to begin service</Text>
            </View>
            <Text style={[styles.pinCode, { color: '#1D4ED8' }]}>{booking.startOtp || '4821'}</Text>
          </View>
        )}

        {userRole !== 'worker' && booking.status === 'Active' && (
          <View style={[styles.pinCard, { backgroundColor: '#ECFDF5', borderColor: '#10B981' }]}>
            <Ionicons name="shield-checkmark" size={26} color="#10B981" />
            <View style={styles.pinDetails}>
              <Text style={[styles.pinTitle, { color: '#065F46' }]}>Completion OTP (OTP 2)</Text>
              <Text style={[styles.pinSub, { color: '#065F46' }]}>Share with {booking.workerName} ONLY after inspecting finished service to release payment</Text>
            </View>
            <Text style={[styles.pinCode, { color: '#047857' }]}>{booking.endOtp || '8394'}</Text>
          </View>
        )}

        {booking.status === 'Completed' && (
          <View style={styles.completedCard}>
            <Ionicons name="checkmark-circle" size={32} color="#10B981" />
            <View style={{ marginLeft: 12, flex: 1 }}>
              <Text style={styles.completedTitle}>Service Completed</Text>
              <Text style={styles.completedSub}>
                {booking.review
                  ? `Rated ${booking.review.rating}★${booking.review.comment ? ` — "${booking.review.comment}"` : ''}`
                  : `Payment has been credited to ${booking.workerName}'s wallet.`}
              </Text>
              {userRole !== 'worker' && !booking.review && (
                <TouchableOpacity
                  style={[styles.commBtn, { marginTop: 8, marginHorizontal: 0, backgroundColor: '#10B981' }]}
                  onPress={handleCompleteService}
                >
                  <Ionicons name="star" size={16} color="#FFF" />
                  <Text style={[styles.commBtnText, { color: '#FFF' }]}>Rate Service</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        )}

        {/* LIVE SECURE CHAT SECTION */}
        <View style={styles.chatSection}>
          <Text style={styles.chatHeaderTitle}>Secure Session Chat</Text>
          <ScrollView
            ref={chatScrollRef}
            style={styles.chatScroll}
            contentContainerStyle={styles.chatScrollContent}
            nestedScrollEnabled={true}
          >
            {chatMessages.length === 0 ? (
              <Text style={styles.emptyChatText}>No messages yet. Say hello to your assistant!</Text>
            ) : (
              chatMessages.map((msg, index) => {
                const mySender = userRole === 'worker' ? 'worker' : 'customer';
                const isMe = msg.sender === mySender;
                return (
                  <View 
                    key={index} 
                    style={[styles.chatBubble, isMe ? styles.chatMe : styles.chatOther]}
                  >
                    <Text style={[styles.chatText, isMe ? styles.chatTextMe : styles.chatTextOther]}>
                      {msg.text}
                    </Text>
                    <Text style={styles.chatTime}>
                      {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </Text>
                  </View>
                );
              })
            )}
          </ScrollView>

          <View style={styles.inputContainer}>
            <TextInput
              placeholder="Type secure message..."
              value={typedMessage}
              onChangeText={setTypedMessage}
              style={styles.chatInput}
            />
            <TouchableOpacity onPress={sendMessage} style={styles.sendBtn}>
              <Ionicons name="send" size={18} color="#FFF" />
            </TouchableOpacity>
          </View>
        </View>

      </ScrollView>

      {/* CALL MODAL */}
      <Modal
        animationType="fade"
        transparent={true}
        visible={callModalVisible}
        onRequestClose={() => setCallModalVisible(false)}
      >
        <View style={styles.callOverlay}>
          <View style={styles.callContainer}>
            <Image source={{ uri: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=150' }} style={styles.callAvatar} />
            <Text style={styles.callName}>{booking.workerName}</Text>
            <Text style={styles.callStatus}>{callStatus}</Text>

            {callType === 'Video' && (
              <View style={styles.videoPreview}>
                <Ionicons name="camera" size={32} color="#FFF" />
                <Text style={{ color: '#FFF', fontSize: 11, marginTop: 4 }}>Simulating video stream...</Text>
              </View>
            )}

            <View style={styles.callControls}>
              <TouchableOpacity style={styles.controlBtn}>
                <Ionicons name="mic-off" size={24} color="#FFF" />
              </TouchableOpacity>
              <TouchableOpacity style={[styles.controlBtn, styles.hangUpBtn]} onPress={() => setCallModalVisible(false)}>
                <Ionicons name="call-end" size={24} color="#FFF" />
              </TouchableOpacity>
              <TouchableOpacity style={styles.controlBtn}>
                <Ionicons name="volume-high" size={24} color="#FFF" />
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* INCIDENT REPORT MODAL */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={incidentModalVisible}
        onRequestClose={() => setIncidentModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>File Incident Report</Text>
              <TouchableOpacity onPress={() => setIncidentModalVisible(false)}>
                <Ionicons name="close" size={24} color={Colors.light.text} />
              </TouchableOpacity>
            </View>

            <View style={styles.modalBody}>
              <Text style={styles.modalLabel}>Describe Safety / Service Issue</Text>
              <TextInput
                placeholder="Details of the incident (e.g. late arrival, safety violation)..."
                value={incidentText}
                onChangeText={setIncidentText}
                multiline={true}
                numberOfLines={4}
                style={[styles.modalInput, { height: 100, textAlignVertical: 'top' }]}
              />
              <TouchableOpacity style={[styles.confirmBtn, { backgroundColor: '#EF4444' }]} onPress={submitIncidentReport}>
                <Text style={styles.confirmBtnText}>Submit to Compliance Desk</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* RATING MODAL */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={ratingModalVisible}
        onRequestClose={() => setRatingModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Rate Assistance Service</Text>
              <TouchableOpacity onPress={() => setRatingModalVisible(false)}>
                <Ionicons name="close" size={24} color={Colors.light.text} />
              </TouchableOpacity>
            </View>

            <View style={styles.modalBody}>
              <Text style={styles.modalLabel}>Rating Stars</Text>
              <View style={styles.starRow}>
                {[1, 2, 3, 4, 5].map((star) => (
                  <TouchableOpacity key={star} onPress={() => setRatingVal(star)}>
                    <Ionicons 
                      name={star <= ratingVal ? "star" : "star-outline"} 
                      size={32} 
                      color="#F59E0B" 
                      style={{ marginHorizontal: 6 }} 
                    />
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.modalLabel}>Leave Comments</Text>
              <TextInput
                placeholder="Write your feedback..."
                value={commentText}
                onChangeText={setCommentText}
                style={styles.modalInput}
              />

              <TouchableOpacity style={styles.confirmBtn} onPress={submitRating}>
                <Text style={styles.confirmBtnText}>Submit & Release Funds</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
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
  backBtn: {
    marginTop: 12,
    backgroundColor: '#4F46E5',
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 8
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
  sosTopBtn: {
    backgroundColor: '#EF4444',
    paddingVertical: 6,
    paddingHorizontal: 14,
    borderRadius: 16
  },
  sosFlasher: {
    backgroundColor: '#DC2626'
  },
  sosTopBtnText: {
    color: '#FFF',
    fontWeight: '800',
    fontSize: 11,
    letterSpacing: 0.5
  },
  scrollContent: {
    padding: 16
  },
  mapContainer: {
    backgroundColor: '#FFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 12,
    marginBottom: 16
  },
  mapTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 10
  },
  vectorMap: {
    height: 180,
    backgroundColor: '#F1F5F9',
    borderRadius: 8,
    overflow: 'hidden',
    position: 'relative'
  },
  mapNode: {
    width: 28,
    height: 28,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'absolute',
    zIndex: 10
  },
  customerNode: {
    backgroundColor: '#10B981'
  },
  workerMarker: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#4F46E5',
    justifyContent: 'center',
    alignItems: 'center',
    position: 'absolute',
    zIndex: 10
  },
  nodePulse: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(16, 185, 129, 0.2)',
    position: 'absolute'
  },
  workerPulse: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(79, 70, 229, 0.2)',
    position: 'absolute'
  },
  vectorRoad: {
    backgroundColor: '#FFF',
    borderRadius: 6,
    position: 'absolute'
  },
  mapLegend: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginTop: 10
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center'
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 6
  },
  legendText: {
    fontSize: 11,
    color: '#64748B'
  },
  workerDetailCard: {
    backgroundColor: '#FFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 16,
    marginBottom: 16
  },
  workerMeta: {
    flexDirection: 'row',
    alignItems: 'center'
  },
  workerAvatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    marginRight: 12,
    backgroundColor: '#F1F5F9'
  },
  workerNameText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A'
  },
  workerCategoryText: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2
  },
  trustBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4
  },
  trustBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#059669',
    marginLeft: 3
  },
  commsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 16,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9'
  },
  commBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#EEF2FF',
    paddingVertical: 8,
    borderRadius: 8,
    marginHorizontal: 4
  },
  commBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#4F46E5',
    marginLeft: 6
  },
  reportBtn: {
    backgroundColor: '#FEF2F2'
  },
  pinCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: 12,
    padding: 14,
    marginBottom: 16
  },
  pinDetails: {
    flex: 1,
    marginLeft: 12,
    marginRight: 8
  },
  pinTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1E40AF'
  },
  pinSub: {
    fontSize: 10,
    color: '#1E40AF',
    marginTop: 2
  },
  pinCode: {
    fontSize: 22,
    fontWeight: '900',
    color: '#1E40AF',
    letterSpacing: 1
  },
  liveServiceCard: {
    backgroundColor: '#FFF1F2',
    borderWidth: 1,
    borderColor: '#FECDD3',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16
  },
  liveIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6
  },
  redDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#EF4444',
    marginRight: 6
  },
  liveText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#BE123C',
    letterSpacing: 0.5
  },
  liveDesc: {
    fontSize: 11,
    color: '#9F1239',
    lineHeight: 16
  },
  completeBtn: {
    backgroundColor: '#10B981',
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 14
  },
  completeBtnText: {
    color: '#FFF',
    fontSize: 13,
    fontWeight: '700'
  },
  completedCard: {
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: 12,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16
  },
  completedTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#065F46'
  },
  completedSub: {
    fontSize: 12,
    color: '#047857',
    marginTop: 2
  },
  chatSection: {
    backgroundColor: '#FFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
    height: 320
  },
  chatHeaderTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 10
  },
  chatScroll: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderRadius: 8,
    padding: 8
  },
  chatScrollContent: {
    paddingBottom: 8
  },
  emptyChatText: {
    fontSize: 11,
    color: '#94A3B8',
    textAlign: 'center',
    marginTop: 40
  },
  chatBubble: {
    maxWidth: '80%',
    padding: 10,
    borderRadius: 12,
    marginVertical: 4
  },
  chatMe: {
    backgroundColor: '#4F46E5',
    alignSelf: 'flex-end',
    borderBottomRightRadius: 2
  },
  chatOther: {
    backgroundColor: '#E2E8F0',
    alignSelf: 'flex-start',
    borderBottomLeftRadius: 2
  },
  chatText: {
    fontSize: 13
  },
  chatTextMe: {
    color: '#FFF'
  },
  chatTextOther: {
    color: '#0F172A'
  },
  chatTime: {
    fontSize: 9,
    color: 'rgba(255,255,255,0.6)',
    alignSelf: 'flex-end',
    marginTop: 4
  },
  inputContainer: {
    flexDirection: 'row',
    marginTop: 10,
    alignItems: 'center'
  },
  chatInput: {
    flex: 1,
    backgroundColor: '#F1F5F9',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 13,
    color: '#0F172A'
  },
  sendBtn: {
    backgroundColor: '#4F46E5',
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8
  },

  // CALL OVERLAY
  callOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.95)',
    justifyContent: 'center',
    alignItems: 'center'
  },
  callContainer: {
    alignItems: 'center',
    width: '90%'
  },
  callAvatar: {
    width: 100,
    height: 100,
    borderRadius: 50,
    borderWidth: 3,
    borderColor: '#4F46E5',
    marginBottom: 20
  },
  callName: {
    fontSize: 22,
    fontWeight: '800',
    color: '#FFF'
  },
  callStatus: {
    fontSize: 14,
    color: '#94A3B8',
    marginTop: 6
  },
  videoPreview: {
    width: 240,
    height: 160,
    backgroundColor: '#1E293B',
    borderRadius: 10,
    marginTop: 20,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#334155'
  },
  callControls: {
    flexDirection: 'row',
    marginTop: 40,
    justifyContent: 'center'
  },
  controlBtn: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#334155',
    justifyContent: 'center',
    alignItems: 'center',
    marginHorizontal: 14
  },
  hangUpBtn: {
    backgroundColor: '#EF4444'
  },

  // MODAL OVERLAYS
  modalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(15, 23, 42, 0.5)'
  },
  modalContent: {
    backgroundColor: '#FFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    paddingBottom: 14
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A'
  },
  modalBody: {
    paddingVertical: 16
  },
  modalLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
    marginTop: 12,
    marginBottom: 8
  },
  modalInput: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#0F172A',
    marginBottom: 16
  },
  confirmBtn: {
    backgroundColor: '#4F46E5',
    borderRadius: 8,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 10
  },
  confirmBtnText: {
    color: '#FFF',
    fontSize: 14,
    fontWeight: '700'
  },
  starRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginVertical: 12
  }
});
