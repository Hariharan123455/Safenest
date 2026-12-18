import { API_BASE_URL } from '@/constants/api';
import { Colors } from '@/constants/theme';
import { customAuth, authFetch } from '@/utils/auth';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export default function AIAssistantScreen() {
  const router = useRouter();
  const [chatMessages, setChatMessages] = useState([
    { sender: 'ai', text: 'Hi! I am NestAI, your domestic safety companion. Ask me anything about home services, safety checklists, worker background status, or how to file emergency alerts.', timestamp: new Date().toISOString() }
  ]);
  const [typedMsg, setTypedMsg] = useState('');
  const [sending, setSending] = useState(false);

  // Safety Score parameters
  const [kycVetted, setKycVetted] = useState(true);
  const [sosActive, setSosActive] = useState(true);
  const [gpsSharing, setGpsSharing] = useState(true);
  const [faceCheck, setFaceCheck] = useState(false);

  const chatScrollRef = useRef();

  const handleSendMessage = async () => {
    if (!typedMsg.trim()) return;
    const userText = typedMsg.trim();
    setTypedMsg('');

    const userMsg = { sender: 'customer', text: userText, timestamp: new Date().toISOString() };
    setChatMessages(prev => [...prev, userMsg]);
    setSending(true);

    // Auto-scroll chat
    setTimeout(() => chatScrollRef.current?.scrollToEnd({ animated: true }), 100);

    try {
      const { data: sessionData } = await customAuth.getSession();
      const userId = sessionData?.session?.user?.id;
      const response = await authFetch(`${API_BASE_URL}/ai/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: userText, userId })
      });
      if (response.ok) {
        const reply = await response.json();
        setChatMessages(prev => [...prev, reply]);
      } else {
        throw new Error();
      }
    } catch (e) {
      // Local heuristic chatbot fallback
      const reply = {
        sender: 'ai',
        text: getLocalReply(userText),
        timestamp: new Date().toISOString()
      };
      setChatMessages(prev => [...prev, reply]);
    } finally {
      setSending(false);
      setTimeout(() => chatScrollRef.current?.scrollToEnd({ animated: true }), 100);
    }
  };

  const getLocalReply = (text) => {
    const lower = text.toLowerCase();
    if (lower.includes('sos') || lower.includes('emergency') || lower.includes('danger')) {
      return "SOS WARNING: Click the red SOS button on your screen to immediately alert emergency contacts, sound local siren, and dispatch security responders.";
    }
    if (lower.includes('verify') || lower.includes('kyc') || lower.includes('safety')) {
      return "All active workers undergo rigorous background checks including PAN/Aadhaar validation. Verification badges are awarded upon successful Admin KYC reviews.";
    }
    if (lower.includes('book') || lower.includes('hire')) {
      return "Choose a service category on the home screen, select a verified assistant, configure hours, and pay securely using your SAFENEST wallet.";
    }
    return "I am SAFENEST support AI. You can review worker trust ratings, schedule verified bookings, and rely on real-time security tracking during any active domestic job.";
  };

  // Compute live safety score
  let safetyScore = 50;
  if (kycVetted) safetyScore += 15;
  if (sosActive) safetyScore += 15;
  if (gpsSharing) safetyScore += 10;
  if (faceCheck) safetyScore += 10;

  return (
    <SafeAreaView style={styles.container}>
      {/* HEADER */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={24} color={Colors.light.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>AI Nest Hub</Text>
        <View style={{ width: 24 }} />
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>

        {/* SAFETY CALCULATOR */}
        <View style={styles.sectionCard}>
          <Text style={styles.sectionCardTitle}>Nest Trust-Score Simulator</Text>
          <Text style={styles.sectionCardSub}>Simulate profile safeguards to check active trust score metrics.</Text>

          <View style={styles.scoreContainer}>
            <View style={styles.gaugeBackground}>
              <Text style={styles.scoreValue}>{safetyScore}%</Text>
              <Text style={styles.scoreLabel}>Platform Safety Rating</Text>
            </View>
          </View>

          {/* Config switches */}
          <View style={styles.switchRow}>
            <View style={styles.switchText}>
              <Text style={styles.switchTitle}>Aadhaar & PAN Vetting (+15%)</Text>
              <Text style={styles.switchSub}>Verified background documentation</Text>
            </View>
            <Switch value={kycVetted} onValueChange={setKycVetted} trackColor={{ true: '#10B981' }} />
          </View>

          <View style={styles.switchRow}>
            <View style={styles.switchText}>
              <Text style={styles.switchTitle}>Emergency SOS Integration (+15%)</Text>
              <Text style={styles.switchSub}>One-tap siren and dispatch link</Text>
            </View>
            <Switch value={sosActive} onValueChange={setSosActive} trackColor={{ true: '#10B981' }} />
          </View>

          <View style={styles.switchRow}>
            <View style={styles.switchText}>
              <Text style={styles.switchTitle}>Live GPS Sharing (+10%)</Text>
              <Text style={styles.switchSub}>Track assistant location route en route</Text>
            </View>
            <Switch value={gpsSharing} onValueChange={setGpsSharing} trackColor={{ true: '#10B981' }} />
          </View>

          <View style={styles.switchRow}>
            <View style={styles.switchText}>
              <Text style={styles.switchTitle}>Face Recognition check (+10%)</Text>
              <Text style={styles.switchSub}>Biometrics verified at doorstep</Text>
            </View>
            <Switch value={faceCheck} onValueChange={setFaceCheck} trackColor={{ true: '#10B981' }} />
          </View>
        </View>

        {/* AI CHATBOT */}
        <View style={styles.chatSection}>
          <View style={styles.aiChatHeader}>
            <Ionicons name="sparkles" size={18} color={Colors.light.primary} />
            <Text style={styles.aiChatTitle}>NestAI Safety Assistant</Text>
          </View>

          <ScrollView
            ref={chatScrollRef}
            style={styles.chatScroll}
            contentContainerStyle={styles.chatScrollContent}
            nestedScrollEnabled={true}
          >
            {chatMessages.map((msg, index) => {
              const isAi = msg.sender === 'ai';
              return (
                <View key={index} style={[styles.bubbleContainer, isAi ? styles.aiContainer : styles.userContainer]}>
                  {isAi && (
                    <View style={styles.botAvatar}>
                      <Ionicons name="shield-checkmark" size={14} color="#FFF" />
                    </View>
                  )}
                  <View style={[styles.chatBubble, isAi ? styles.bubbleBot : styles.bubbleUser]}>
                    <Text style={[styles.chatText, isAi ? styles.textBot : styles.textUser]}>
                      {msg.text}
                    </Text>
                  </View>
                </View>
              );
            })}
            {sending && (
              <View style={styles.aiContainer}>
                <ActivityIndicator size="small" color={Colors.light.primary} style={{ marginLeft: 8 }} />
              </View>
            )}
          </ScrollView>

          <View style={styles.inputContainer}>
            <TextInput
              placeholder="Ask NestAI about rules, KYC, and security..."
              value={typedMsg}
              onChangeText={setTypedMsg}
              style={styles.chatInput}
              onSubmitEditing={handleSendMessage}
            />
            <TouchableOpacity onPress={handleSendMessage} style={styles.sendBtn}>
              <Ionicons name="arrow-up" size={18} color="#FFF" />
            </TouchableOpacity>
          </View>
        </View>

      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC'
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
  sectionCard: {
    backgroundColor: '#FFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 16,
    marginBottom: 16
  },
  sectionCardTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A'
  },
  sectionCardSub: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
    marginBottom: 14
  },
  scoreContainer: {
    alignItems: 'center',
    marginVertical: 16
  },
  gaugeBackground: {
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: '#F1F5F9',
    borderWidth: 6,
    borderColor: '#10B981',
    alignItems: 'center',
    justifyContent: 'center'
  },
  scoreValue: {
    fontSize: 28,
    fontWeight: '900',
    color: '#0F172A'
  },
  scoreLabel: {
    fontSize: 9,
    color: '#64748B',
    textAlign: 'center',
    marginTop: 4,
    width: 80
  },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9'
  },
  switchText: {
    flex: 1,
    marginRight: 10
  },
  switchTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0F172A'
  },
  switchSub: {
    fontSize: 10,
    color: '#64748B',
    marginTop: 2
  },
  chatSection: {
    backgroundColor: '#FFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
    height: 380
  },
  aiChatHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12
  },
  aiChatTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#4F46E5',
    marginLeft: 6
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
  bubbleContainer: {
    flexDirection: 'row',
    marginVertical: 6,
    alignItems: 'flex-end'
  },
  aiContainer: {
    alignSelf: 'flex-start'
  },
  userContainer: {
    alignSelf: 'flex-end'
  },
  botAvatar: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#4F46E5',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 6
  },
  chatBubble: {
    maxWidth: '85%',
    padding: 10,
    borderRadius: 12
  },
  bubbleBot: {
    backgroundColor: '#E2E8F0',
    borderBottomLeftRadius: 2
  },
  bubbleUser: {
    backgroundColor: '#4F46E5',
    borderBottomRightRadius: 2
  },
  chatText: {
    fontSize: 13,
    lineHeight: 18
  },
  textBot: {
    color: '#0F172A'
  },
  textUser: {
    color: '#FFF'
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
  }
});
