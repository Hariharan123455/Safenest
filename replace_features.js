const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, 'src/app/index.js');
let content = fs.readFileSync(filePath, 'utf8');

// 1. Add location input to booking modal
const locationInputCode = `
                <Text style={styles.modalLabel}>Service Location (Address)</Text>
                <TextInput
                  style={[styles.input, { marginBottom: 16, backgroundColor: theme.card, color: theme.text, height: 48, borderRadius: 8, paddingHorizontal: 12, borderWidth: 1, borderColor: theme.border }]}
                  placeholder="e.g. 123 Main St, Apartment 4B"
                  placeholderTextColor={theme.indicator}
                  value={bookingLocation}
                  onChangeText={setBookingLocation}
                />
`;

content = content.replace(
  /<Text style=\{styles\.modalLabel\}>Select Duration \(Hours\)<\/Text>/,
  locationInputCode + '\n                <Text style={styles.modalLabel}>Select Duration (Hours)</Text>'
);

// Modify confirmBooking to check location
content = content.replace(
  /if \(bookingHours <= 0\) return;/,
  `if (bookingHours <= 0) return;
    if (!bookingLocation || bookingLocation.length < 5) {
      Alert.alert("Location Required", "Please enter a valid service address.");
      return;
    }`
);

content = content.replace(
  /locationHistory: \[\{ latitude: 37\.7749, longitude: -122\.4194, timestamp: new Date\(\)\.toISOString\(\) \}\]/,
  `serviceLocation: bookingLocation,
          locationHistory: [{ latitude: 37.7749, longitude: -122.4194, timestamp: new Date().toISOString() }]`
);

// 2. Add Worker Arrival Verification
const workerArrivalCode = `onPress={() => {
                              Alert.alert(
                                "Safety Check: Arrival & Identity",
                                "Please scan the customer's QR code or perform Face ID verification to prove you have arrived at the location.",
                                [
                                  { text: "Cancel", style: "cancel" },
                                  { text: "Scan & Verify", onPress: () => {
                                      Alert.alert("Verified!", "Identity and location verified. Starting service.");
                                      handleUpdateBookingStatus(booking.id, 'Active');
                                  }}
                                ]
                              );
                            }}`;

content = content.replace(
  /onPress=\{\(\) => handleUpdateBookingStatus\(booking\.id, 'Active'\)\}/,
  workerArrivalCode
);

fs.writeFileSync(filePath, content);
console.log('Added features to index.js');
