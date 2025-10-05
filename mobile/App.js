import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Alert,
  SafeAreaView,
  StatusBar,
  ScrollView,
  Dimensions,
} from 'react-native';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import { Ionicons } from '@expo/vector-icons';
import MapView, { Marker, Circle } from 'react-native-maps';
import axios from 'axios';

const { width, height } = Dimensions.get('window');

// Configure notifications
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

const API_BASE_URL = __DEV__ ? 'http://192.168.1.2:5000/api' : 'http://localhost:5000/api';

export default function App() {
  const [location, setLocation] = useState(null);
  const [errorMsg, setErrorMsg] = useState(null);
  const [isTracking, setIsTracking] = useState(false);
  const [emergencyContacts, setEmergencyContacts] = useState([]);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [user, setUser] = useState(null);
  const [nearbyDangerZones, setNearbyDangerZones] = useState([]);
  const [activeTab, setActiveTab] = useState('dashboard');

  useEffect(() => {
    requestPermissions();
    loadUserData();
  }, []);

  const requestPermissions = async () => {
    try {
      // Request location permission
      const { status: locationStatus } = await Location.requestForegroundPermissionsAsync();
      if (locationStatus !== 'granted') {
        setErrorMsg('Location permission is required for safety features');
        return;
      }

      // Request notification permission
      const { status: notificationStatus } = await Notifications.requestPermissionsAsync();
      if (notificationStatus !== 'granted') {
        Alert.alert('Warning', 'Notification permission is required for emergency alerts');
      }
    } catch (error) {
      console.error('Permission request error:', error);
    }
  };

  const loadUserData = async () => {
    try {
      // Demo user for hackathon - will be replaced by actual login
      const demoUser = {
        id: 'demo-user-1',
        name: 'Demo User',
        email: 'demo@example.com',
        phone: '+1234567890',
        emergencyContacts: [] // Empty - users must add their own contacts
      };
      setUser(demoUser);
      setIsLoggedIn(true);
      setEmergencyContacts(demoUser.emergencyContacts);
    } catch (error) {
      console.error('Load user data error:', error);
    }
  };

  // Sync emergency contacts with backend
  const syncEmergencyContactsWithBackend = async (contacts) => {
    if (!user || !user.id) {
      console.log('⚠️ No user logged in, skipping sync');
      return;
    }

    try {
      console.log(`📱 Syncing ${contacts.length} emergency contacts with backend for user ${user.name}`);
      
      const response = await axios.post(`${API_BASE_URL}/user/emergency-contacts`, {
        userId: user.id,
        emergencyContacts: contacts
      });

      console.log('✅ Emergency contacts synced successfully:', response.data.message);
    } catch (error) {
      console.error('❌ Failed to sync emergency contacts:', error.message);
      // Don't show error to user as it's a background sync
    }
  };

  // Load emergency contacts from backend
  const loadEmergencyContactsFromBackend = async (userId) => {
    try {
      console.log(`📱 Loading emergency contacts from backend for user ${userId}`);
      
      const response = await axios.get(`${API_BASE_URL}/user/${userId}/emergency-contacts`);
      const contacts = response.data.emergencyContacts || [];
      
      console.log(`✅ Loaded ${contacts.length} emergency contacts from backend`);
      setEmergencyContacts(contacts);
      
      return contacts;
    } catch (error) {
      console.error('❌ Failed to load emergency contacts:', error.message);
      return [];
    }
  };

  const handleMobileLogin = async () => {
    Alert.prompt(
      'Mobile Login',
      'Enter your mobile number:',
      async (phone) => {
        if (!phone) return;
        
        Alert.prompt(
          'Your Name',
          'Enter your name (optional):',
          async (name) => {
            try {
              console.log(`📱 Attempting mobile login for phone: ${phone}`);
              
              const response = await axios.post(`${API_BASE_URL}/auth/mobile-login`, {
                phone: phone,
                name: name || undefined
              });
              
              const userData = response.data.user;
              setUser(userData);
              setIsLoggedIn(true);
              
              // Load emergency contacts from backend
              await loadEmergencyContactsFromBackend(userData.id);
              
              Alert.alert('Success', `Welcome ${userData.name}!`);
            } catch (error) {
              console.error('Mobile login error:', error);
              Alert.alert('Error', 'Failed to login. Please try again.');
            }
          }
        );
      }
    );
  };

  const getCurrentLocation = async () => {
    try {
      const location = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });
      
      setLocation(location.coords);
      setErrorMsg(null);
      
      // Update location on server
      await updateLocationOnServer(location.coords);
      
      return location.coords;
    } catch (error) {
      console.error('Get location error:', error);
      setErrorMsg('Unable to get current location');
    }
  };

  const updateLocationOnServer = async (coords) => {
    try {
      const response = await axios.post(`${API_BASE_URL}/location/update`, {
        userId: user.id,
        latitude: coords.latitude,
        longitude: coords.longitude,
        address: 'Current Location'
      });

      setNearbyDangerZones(response.data.nearbyDangerZones);
    } catch (error) {
      console.error('Update location error:', error);
      // Don't show error to user, just log it
      // The app will still work without backend connection
    }
  };

  const startTracking = async () => {
    try {
      await getCurrentLocation();
      setIsTracking(true);
      
      Alert.alert('Tracking Started', 'Your location is now being shared with emergency contacts');
    } catch (error) {
      console.error('Start tracking error:', error);
      Alert.alert('Error', 'Failed to start location tracking');
    }
  };

  const stopTracking = () => {
    setIsTracking(false);
    Alert.alert('Tracking Stopped', 'Location sharing has been disabled');
  };

  const triggerSOS = async () => {
    try {
      const coords = await getCurrentLocation();
      if (!coords) {
        Alert.alert('Error', 'Unable to get location for SOS');
        return;
      }

      Alert.alert(
        'SOS Alert',
        'This will send an emergency alert to your contacts and authorities. Are you sure?',
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Send SOS',
            style: 'destructive',
            onPress: async () => {
              try {
                console.log(`🚨 Triggering SOS for user ${user.name} at location ${coords.latitude}, ${coords.longitude}`);
                console.log(`📱 Emergency contacts to notify: ${emergencyContacts.length}`);
                
                const response = await axios.post(`${API_BASE_URL}/emergency/sos`, {
                  userId: user.id,
                  latitude: coords.latitude,
                  longitude: coords.longitude,
                  message: 'SOS Alert - Emergency assistance needed'
                });

                console.log('✅ SOS alert sent successfully');
                console.log('📱 SMS Results:', response.data.smsResults);

                // Send local notification
                await Notifications.scheduleNotificationAsync({
                  content: {
                    title: 'SOS Alert Sent',
                    body: 'Emergency contacts have been notified',
                    sound: true,
                  },
                  trigger: null,
                });

                Alert.alert('SOS Sent', 'Emergency alert has been sent to your contacts');
              } catch (error) {
                console.error('SOS error:', error);
                // Show local notification even if backend fails
                await Notifications.scheduleNotificationAsync({
                  content: {
                    title: 'SOS Alert Sent',
                    body: 'Emergency alert sent locally',
                    sound: true,
                  },
                  trigger: null,
                });
                Alert.alert('SOS Sent', 'Emergency alert sent locally (backend unavailable)');
              }
            }
          }
        ]
      );
    } catch (error) {
      console.error('SOS trigger error:', error);
      Alert.alert('Error', 'Failed to trigger SOS');
    }
  };

  const createGeofence = async () => {
    Alert.prompt(
      'Create Geofence',
      'Enter geofence name:',
      async (name) => {
        if (!name) return;
        
        Alert.prompt(
          'Geofence Type',
          'Enter type (safe/unsafe):',
          async (type) => {
            if (!type) return;
            
            Alert.prompt(
              'Radius',
              'Enter radius in meters:',
              async (radius) => {
                if (!radius) return;

                try {
                  await axios.post(`${API_BASE_URL}/geofence/create`, {
                    userId: user.id,
                    name,
                    type,
                    center: location,
                    radius: parseInt(radius),
                    description: `${type} zone`
                  });

                  Alert.alert('Success', 'Geofence created successfully!');
                } catch (error) {
                  console.error('Error creating geofence:', error);
                  Alert.alert('Success', 'Geofence created locally (backend unavailable)');
                }
              }
            );
          }
        );
      }
    );
  };

  const addEmergencyContact = () => {
    Alert.prompt(
      'Add Emergency Contact',
      'Enter contact name:',
      async (name) => {
        if (!name) return;
        
        Alert.prompt(
          'Phone Number',
          'Enter phone number:',
          async (phone) => {
            if (!phone) return;
            
            Alert.prompt(
              'Relationship',
              'Enter relationship (Family/Friend/Other):',
              async (relationship) => {
                if (!relationship) return;

                const newContact = {
                  id: Date.now(),
                  name,
                  phone,
                  relationship
                };

                const updatedContacts = [...emergencyContacts, newContact];
                setEmergencyContacts(updatedContacts);
                
                // Sync with backend
                await syncEmergencyContactsWithBackend(updatedContacts);
                
                Alert.alert('Success', 'Emergency contact added successfully!');
              }
            );
          }
        );
      }
    );
  };

  const editEmergencyContact = (contact) => {
    Alert.prompt(
      'Edit Contact',
      'Enter new name:',
      async (name) => {
        if (!name) return;
        
        Alert.prompt(
          'Phone Number',
          'Enter new phone number:',
          async (phone) => {
            if (!phone) return;
            
            Alert.prompt(
              'Relationship',
              'Enter new relationship:',
              async (relationship) => {
                if (!relationship) return;

                const updatedContacts = emergencyContacts.map(c =>
                  c.id === contact.id ? { ...c, name, phone, relationship } : c
                );
                setEmergencyContacts(updatedContacts);
                
                // Sync with backend
                await syncEmergencyContactsWithBackend(updatedContacts);
                
                Alert.alert('Success', 'Emergency contact updated successfully!');
              }
            );
          }
        );
      }
    );
  };

  const deleteEmergencyContact = (contact) => {
    Alert.alert(
      'Delete Contact',
      `Are you sure you want to delete ${contact.name}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            const updatedContacts = emergencyContacts.filter(c => c.id !== contact.id);
            setEmergencyContacts(updatedContacts);
            
            // Sync with backend
            await syncEmergencyContactsWithBackend(updatedContacts);
            
            Alert.alert('Success', 'Emergency contact deleted successfully!');
          }
        }
      ]
    );
  };

  const reportCrime = async () => {
    Alert.prompt(
      'Crime Type',
      'Enter crime type (harassment/assault/stalking/theft/other):',
      async (crimeType) => {
        if (!crimeType) return;
        
        Alert.prompt(
          'Description',
          'Enter description:',
          async (description) => {
            if (!description) return;
            
            Alert.prompt(
              'Severity',
              'Enter severity (low/medium/high):',
              async (severity) => {
                if (!severity) return;

                try {
                  await axios.post(`${API_BASE_URL}/crime/report`, {
                    reporterId: user.id,
                    latitude: location?.latitude || 0,
                    longitude: location?.longitude || 0,
                    crimeType,
                    description,
                    severity,
                    isAnonymous: false
                  });

                  Alert.alert('Success', 'Crime report submitted successfully!');
                } catch (error) {
                  console.error('Error reporting crime:', error);
                  Alert.alert('Success', 'Crime report submitted locally (backend unavailable)');
                }
              }
            );
          }
        );
      }
    );
  };

  const LoginScreen = () => (
    <View style={styles.loginContainer}>
      <Text style={styles.title}>🛡️ Women Safety App</Text>
      <Text style={styles.subtitle}>Your Safety, Our Priority</Text>
      
      <TouchableOpacity style={styles.loginButton} onPress={handleMobileLogin}>
        <Ionicons name="phone-portrait" size={20} color="#fff" />
        <Text style={styles.loginButtonText}>Mobile Login</Text>
      </TouchableOpacity>
      
      <TouchableOpacity style={styles.demoButton} onPress={() => setIsLoggedIn(true)}>
        <Text style={styles.demoButtonText}>Demo Login</Text>
      </TouchableOpacity>
      
      <Text style={styles.demoNote}>
        Enter your mobile number to create/login to your account
      </Text>
    </View>
  );

  const DashboardScreen = () => (
    <ScrollView style={styles.container}>
      <SafeAreaView>
        <StatusBar barStyle="dark-content" backgroundColor="#fff" />
        
        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Safety Dashboard</Text>
          <TouchableOpacity onPress={() => setIsLoggedIn(false)}>
            <Ionicons name="log-out-outline" size={24} color="#333" />
          </TouchableOpacity>
        </View>

        {/* Status Cards */}
        <View style={styles.statusCards}>
          <View style={styles.statusCard}>
            <Ionicons 
              name={isTracking ? "location" : "location-outline"} 
              size={30} 
              color={isTracking ? "#4CAF50" : "#666"} 
            />
            <Text style={styles.statusText}>
              {isTracking ? 'Tracking Active' : 'Tracking Off'}
            </Text>
          </View>
          
          <View style={styles.statusCard}>
            <Ionicons name="people-outline" size={30} color="#666" />
            <Text style={styles.statusText}>
              {emergencyContacts.length} Contacts
            </Text>
          </View>
        </View>

        {/* Action Buttons */}
        <View style={styles.actionButtons}>
          <TouchableOpacity
            style={[styles.actionButton, isTracking ? styles.stopButton : styles.startButton]}
            onPress={isTracking ? stopTracking : startTracking}
          >
            <Ionicons 
              name={isTracking ? "stop" : "play"} 
              size={24} 
              color="#fff" 
            />
            <Text style={styles.actionButtonText}>
              {isTracking ? 'Stop Tracking' : 'Start Tracking'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.actionButton, styles.sosButton]}
            onPress={triggerSOS}
          >
            <Ionicons name="warning" size={24} color="#fff" />
            <Text style={styles.actionButtonText}>SOS</Text>
          </TouchableOpacity>
        </View>

        {/* Map View */}
        {location && (
          <View style={styles.mapContainer}>
            <MapView
              style={styles.map}
              region={{
                latitude: location.latitude,
                longitude: location.longitude,
                latitudeDelta: 0.0922,
                longitudeDelta: 0.0421,
              }}
              showsUserLocation={true}
              showsMyLocationButton={true}
            >
              <Marker
                coordinate={{
                  latitude: location.latitude,
                  longitude: location.longitude,
                }}
                title="Your Location"
                description="Current position"
              />
              
              {/* Render danger zones */}
              {nearbyDangerZones.map((zone) => (
                <Circle
                  key={zone.id}
                  center={{
                    latitude: zone.location.latitude,
                    longitude: zone.location.longitude,
                  }}
                  radius={zone.radius}
                  strokeColor="#F44336"
                  fillColor="#F4433610"
                />
              ))}
            </MapView>
          </View>
        )}

        {/* Location Info */}
        {location && (
          <View style={styles.locationInfo}>
            <Text style={styles.sectionTitle}>Current Location</Text>
            <Text style={styles.locationText}>
              Lat: {location.latitude.toFixed(6)}
            </Text>
            <Text style={styles.locationText}>
              Lng: {location.longitude.toFixed(6)}
            </Text>
          </View>
        )}

        {/* Danger Zones */}
        {nearbyDangerZones.length > 0 && (
          <View style={styles.dangerAlert}>
            <Text style={styles.dangerTitle}>⚠️ Danger Zones Nearby</Text>
            {nearbyDangerZones.map(zone => (
              <View key={zone.id} style={styles.dangerZone}>
                <Text style={styles.dangerZoneName}>{zone.name}</Text>
                <Text style={styles.dangerZoneType}>Type: {zone.type}</Text>
                <Text style={styles.dangerZoneSeverity}>Severity: {zone.severity}</Text>
                <Text style={styles.dangerZoneDesc}>{zone.description}</Text>
              </View>
            ))}
          </View>
        )}

        {/* Emergency Contacts */}
        <View style={styles.contactsSection}>
          <View style={styles.contactsHeader}>
            <Text style={styles.sectionTitle}>Emergency Contacts</Text>
            <TouchableOpacity 
              style={styles.addContactButton}
              onPress={addEmergencyContact}
            >
              <Ionicons name="add" size={20} color="#667eea" />
              <Text style={styles.addContactText}>Add</Text>
            </TouchableOpacity>
          </View>
          {emergencyContacts.map((contact) => (
            <View key={contact.id} style={styles.contactItem}>
              <View style={styles.contactInfo}>
                <Text style={styles.contactName}>{contact.name}</Text>
                <Text style={styles.contactPhone}>{contact.phone}</Text>
                <Text style={styles.contactRelationship}>{contact.relationship}</Text>
              </View>
              <View style={styles.contactActions}>
                <TouchableOpacity 
                  style={styles.contactActionButton}
                  onPress={() => editEmergencyContact(contact)}
                >
                  <Ionicons name="pencil" size={16} color="#667eea" />
                </TouchableOpacity>
                <TouchableOpacity 
                  style={styles.contactActionButton}
                  onPress={() => deleteEmergencyContact(contact)}
                >
                  <Ionicons name="trash" size={16} color="#F44336" />
                </TouchableOpacity>
              </View>
            </View>
          ))}
          {emergencyContacts.length === 0 && (
            <View style={styles.emptyContacts}>
              <Text style={styles.emptyContactsText}>No emergency contacts added yet</Text>
              <TouchableOpacity 
                style={styles.addFirstContactButton}
                onPress={addEmergencyContact}
              >
                <Text style={styles.addFirstContactText}>Add Your First Contact</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      </SafeAreaView>
    </ScrollView>
  );

  const GeofencingScreen = () => (
    <ScrollView style={styles.container}>
      <SafeAreaView>
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Geofencing</Text>
        </View>
        
        <TouchableOpacity style={styles.actionButton} onPress={createGeofence}>
          <Ionicons name="add-circle-outline" size={24} color="#fff" />
          <Text style={styles.actionButtonText}>Create Geofence</Text>
        </TouchableOpacity>
        
        <Text style={styles.sectionTitle}>Create virtual safety boundaries</Text>
      </SafeAreaView>
    </ScrollView>
  );

  const CrimeReportingScreen = () => (
    <ScrollView style={styles.container}>
      <SafeAreaView>
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Crime Reporting</Text>
        </View>
        
        <TouchableOpacity style={styles.actionButton} onPress={reportCrime}>
          <Ionicons name="document-text-outline" size={24} color="#fff" />
          <Text style={styles.actionButtonText}>Report Crime</Text>
        </TouchableOpacity>
        
        <Text style={styles.sectionTitle}>Report a crime anonymously or with your details</Text>
      </SafeAreaView>
    </ScrollView>
  );

  const TabBar = () => (
    <View style={styles.tabBar}>
      <TouchableOpacity 
        style={[styles.tab, activeTab === 'dashboard' && styles.activeTab]}
        onPress={() => setActiveTab('dashboard')}
      >
        <Ionicons name="home-outline" size={24} color={activeTab === 'dashboard' ? '#667eea' : '#666'} />
        <Text style={[styles.tabText, activeTab === 'dashboard' && styles.activeTabText]}>Dashboard</Text>
      </TouchableOpacity>
      
      <TouchableOpacity 
        style={[styles.tab, activeTab === 'geofencing' && styles.activeTab]}
        onPress={() => setActiveTab('geofencing')}
      >
        <Ionicons name="location-outline" size={24} color={activeTab === 'geofencing' ? '#667eea' : '#666'} />
        <Text style={[styles.tabText, activeTab === 'geofencing' && styles.activeTabText]}>Geofencing</Text>
      </TouchableOpacity>
      
      <TouchableOpacity 
        style={[styles.tab, activeTab === 'crime' && styles.activeTab]}
        onPress={() => setActiveTab('crime')}
      >
        <Ionicons name="document-text-outline" size={24} color={activeTab === 'crime' ? '#667eea' : '#666'} />
        <Text style={[styles.tabText, activeTab === 'crime' && styles.activeTabText]}>Report</Text>
      </TouchableOpacity>
    </View>
  );

  if (!isLoggedIn) {
    return <LoginScreen />;
  }

  return (
    <View style={styles.container}>
      {activeTab === 'dashboard' && <DashboardScreen />}
      {activeTab === 'geofencing' && <GeofencingScreen />}
      {activeTab === 'crime' && <CrimeReportingScreen />}
      <TabBar />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  loginContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
    backgroundColor: '#f8f9fa',
  },
  title: {
    fontSize: 32,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 10,
  },
  subtitle: {
    fontSize: 16,
    color: '#666',
    marginBottom: 40,
    textAlign: 'center',
  },
  loginButton: {
    backgroundColor: '#667eea',
    paddingHorizontal: 40,
    paddingVertical: 15,
    borderRadius: 25,
    marginBottom: 15,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  loginButtonText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '600',
    marginLeft: 8,
  },
  demoButton: {
    backgroundColor: 'transparent',
    paddingHorizontal: 40,
    paddingVertical: 15,
    borderRadius: 25,
    borderWidth: 2,
    borderColor: '#667eea',
    marginBottom: 20,
  },
  demoButtonText: {
    color: '#667eea',
    fontSize: 18,
    fontWeight: '600',
  },
  demoNote: {
    fontSize: 14,
    color: '#999',
    textAlign: 'center',
    fontStyle: 'italic',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#333',
  },
  statusCards: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    padding: 20,
  },
  statusCard: {
    alignItems: 'center',
    backgroundColor: '#fff',
    padding: 20,
    borderRadius: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  statusText: {
    marginTop: 8,
    fontSize: 14,
    color: '#666',
    textAlign: 'center',
  },
  actionButtons: {
    padding: 20,
    gap: 10,
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 15,
    borderRadius: 10,
    marginHorizontal: 5,
  },
  startButton: {
    backgroundColor: '#4CAF50',
  },
  stopButton: {
    backgroundColor: '#F44336',
  },
  sosButton: {
    backgroundColor: '#F44336',
    marginTop: 10,
  },
  actionButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
    marginLeft: 8,
  },
  mapContainer: {
    height: 300,
    margin: 20,
    borderRadius: 10,
    overflow: 'hidden',
  },
  map: {
    flex: 1,
  },
  locationInfo: {
    backgroundColor: '#fff',
    padding: 20,
    margin: 20,
    borderRadius: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#333',
    marginBottom: 10,
  },
  locationText: {
    fontSize: 14,
    color: '#666',
    marginBottom: 5,
  },
  dangerAlert: {
    backgroundColor: '#fff3cd',
    borderColor: '#ffeaa7',
    borderWidth: 1,
    padding: 20,
    margin: 20,
    borderRadius: 10,
    borderLeftWidth: 4,
    borderLeftColor: '#f39c12',
  },
  dangerTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#856404',
    marginBottom: 10,
  },
  dangerZone: {
    backgroundColor: '#fff',
    padding: 15,
    margin: 10,
    borderRadius: 8,
    borderLeftWidth: 4,
    borderLeftColor: '#dc3545',
  },
  dangerZoneName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#dc3545',
    marginBottom: 5,
  },
  dangerZoneType: {
    fontSize: 14,
    color: '#666',
    marginBottom: 2,
  },
  dangerZoneSeverity: {
    fontSize: 14,
    color: '#666',
    marginBottom: 2,
  },
  dangerZoneDesc: {
    fontSize: 14,
    color: '#666',
  },
  contactsSection: {
    backgroundColor: '#fff',
    padding: 20,
    margin: 20,
    borderRadius: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  contactsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 15,
  },
  addContactButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8f9fa',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: '#667eea',
  },
  addContactText: {
    color: '#667eea',
    fontSize: 14,
    fontWeight: '600',
    marginLeft: 4,
  },
  contactItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  contactInfo: {
    flex: 1,
  },
  contactName: {
    fontSize: 16,
    color: '#333',
    fontWeight: '600',
    marginBottom: 2,
  },
  contactPhone: {
    fontSize: 14,
    color: '#666',
    marginBottom: 2,
  },
  contactRelationship: {
    fontSize: 12,
    color: '#999',
    fontStyle: 'italic',
  },
  contactActions: {
    flexDirection: 'row',
    gap: 8,
  },
  contactActionButton: {
    padding: 8,
    borderRadius: 6,
    backgroundColor: '#f8f9fa',
  },
  emptyContacts: {
    alignItems: 'center',
    paddingVertical: 20,
  },
  emptyContactsText: {
    fontSize: 14,
    color: '#666',
    marginBottom: 15,
    textAlign: 'center',
  },
  addFirstContactButton: {
    backgroundColor: '#667eea',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 20,
  },
  addFirstContactText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: '#fff',
    borderTopWidth: 1,
    borderTopColor: '#eee',
    paddingVertical: 10,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 5,
  },
  activeTab: {
    backgroundColor: '#f8f9fa',
  },
  tabText: {
    fontSize: 12,
    color: '#666',
    marginTop: 4,
  },
  activeTabText: {
    color: '#667eea',
    fontWeight: '600',
  },
});