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
  Modal,
  TextInput,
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

const API_BASE_URL = __DEV__ ? 'http://192.168.1.3:5000/api' : 'http://localhost:5000/api';

export default function App() {
  const [location, setLocation] = useState(null);
  const [errorMsg, setErrorMsg] = useState(null);
  const [isTracking, setIsTracking] = useState(false);
  const [locationSubscription, setLocationSubscription] = useState(null);
  const [emergencyContacts, setEmergencyContacts] = useState([]);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [user, setUser] = useState(null);
  const [nearbyDangerZones, setNearbyDangerZones] = useState([]);
  const [heatmapData, setHeatmapData] = useState([]);
  const [geofences, setGeofences] = useState([]);
  const [activeTab, setActiveTab] = useState('dashboard');
  
  // HERE API States
  const [hereAddress, setHereAddress] = useState(null);
  const [nearbyPlaces, setNearbyPlaces] = useState([]);
  const [trafficConditions, setTrafficConditions] = useState([]);
  const [weatherConditions, setWeatherConditions] = useState(null);
  const [safeRoute, setSafeRoute] = useState(null);
  const [mapImage, setMapImage] = useState(null);
  const [hereLoading, setHereLoading] = useState(false);
  const [notifications, setNotifications] = useState([]);
  
  // Geofence creation modal state
  const [showGeofenceModal, setShowGeofenceModal] = useState(false);
  const [showTypeDropdown, setShowTypeDropdown] = useState(false);
  const [geofenceForm, setGeofenceForm] = useState({
    name: '',
    type: 'safe',
    radius: '100'
  });
  
  const geofenceTypes = [
    { label: 'Safe Zone', value: 'safe' },
    { label: 'Unsafe Zone', value: 'unsafe' }
  ];

  useEffect(() => {
    requestPermissions();
    loadUserData();
  }, []);

  useEffect(() => {
    // Load geofences when user logs in
    if (user && user.id) {
      loadGeofences();
    }
  }, [user]);

  // Cleanup location tracking on unmount
  useEffect(() => {
    return () => {
      if (locationSubscription) {
        console.log(`📍 MOBILE: Cleaning up location subscription on unmount`);
        locationSubscription.remove();
      }
    };
  }, [locationSubscription]);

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
      return null;
    }
  };

  const updateLocationOnServer = async (coords) => {
    try {
      console.log(`\n📡 MOBILE: Sending location update to backend`);
      console.log(`📡 Location: ${coords.latitude.toFixed(6)}, ${coords.longitude.toFixed(6)}`);
      console.log(`📡 User ID: ${user.id}`);
      console.log(`📡 Timestamp: ${new Date().toISOString()}`);
      
      const response = await axios.post(`${API_BASE_URL}/location/update`, {
        userId: user.id,
        latitude: coords.latitude,
        longitude: coords.longitude,
        address: 'Current Location'
      });

      console.log(`📡 Backend response received`);
      console.log(`📡 Nearby danger zones: ${response.data.nearbyDangerZones?.length || 0}`);
      console.log(`📡 Geofence alerts: ${response.data.geofenceAlerts?.length || 0}`);
      
      setNearbyDangerZones(response.data.nearbyDangerZones);
      
      // Check for geofence alerts in response
      if (response.data.geofenceAlerts && response.data.geofenceAlerts.length > 0) {
        console.log(`🚨 MOBILE: Geofence alerts received from backend:`);
        response.data.geofenceAlerts.forEach((alert, index) => {
          console.log(`🚨 Alert ${index + 1}: ${alert.geofenceName} (${alert.type}) - ${alert.alertType}`);
          
          // Show notification to user
          const alertMessage = alert.alertType === 'entry' 
            ? `Entered ${alert.type} zone: ${alert.geofenceName}`
            : `Exited ${alert.type} zone: ${alert.geofenceName}`;
            
          Alert.alert(
            'Geofence Alert',
            alertMessage,
            [{ text: 'OK' }]
          );
          
          // Add to notifications list
          const notification = {
            id: Date.now() + index,
            message: alertMessage,
            timestamp: new Date(),
            type: alert.type,
            geofenceName: alert.geofenceName
          };
          setNotifications(prev => [notification, ...prev.slice(0, 9)]); // Keep last 10
        });
      }
      
      console.log(`✅ Location update completed successfully\n`);
    } catch (error) {
      console.error(`\n❌ MOBILE: Location update error:`);
      console.error(`❌ Location: ${coords.latitude}, ${coords.longitude}`);
      console.error(`❌ User ID: ${user.id}`);
      console.error(`❌ Error: ${error.message}`);
      console.error(`❌ Response: ${error.response?.data || 'No response data'}`);
      console.error(`❌ Timestamp: ${new Date().toISOString()}\n`);
      // Don't show error to user, just log it
      // The app will still work without backend connection
    }
  };

  const startLocationTracking = async () => {
    try {
      console.log(`\n📍 MOBILE: Starting location tracking`);
      console.log(`📍 User: ${user.name} (${user.id})`);
      console.log(`📍 Timestamp: ${new Date().toISOString()}`);
      
      // Request background location permission
      const { status } = await Location.requestBackgroundPermissionsAsync();
      if (status !== 'granted') {
        console.log(`❌ Background location permission not granted`);
        Alert.alert('Permission Required', 'Background location permission is required for geofencing alerts');
        return;
      }
      
      console.log(`✅ Background location permission granted`);
      
      // Start watching position
      const subscription = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.Balanced,
          timeInterval: 30000, // Update every 30 seconds
          distanceInterval: 10, // Update every 10 meters
        },
        (location) => {
          console.log(`📍 MOBILE: Location update received`);
          console.log(`📍 New location: ${location.coords.latitude.toFixed(6)}, ${location.coords.longitude.toFixed(6)}`);
          console.log(`📍 Accuracy: ${location.coords.accuracy}m`);
          console.log(`📍 Timestamp: ${new Date().toISOString()}`);
          
          setLocation(location.coords);
          
          // Send to backend for geofence monitoring
          if (user && user.id) {
            updateLocationOnServer(location.coords);
          }
        }
      );
      
      setLocationSubscription(subscription);
      setIsTracking(true);
      console.log(`✅ Location tracking started successfully`);
      console.log(`✅ Subscription ID: ${subscription}`);
      Alert.alert('Location Tracking Started', 'Your location is now being monitored for geofence alerts');
      
    } catch (error) {
      console.error(`\n❌ MOBILE: Error starting location tracking:`);
      console.error(`❌ User: ${user.name} (${user.id})`);
      console.error(`❌ Error: ${error.message}`);
      console.error(`❌ Timestamp: ${new Date().toISOString()}\n`);
      Alert.alert('Error', 'Failed to start location tracking');
    }
  };

  const stopLocationTracking = () => {
    try {
      console.log(`\n📍 MOBILE: Stopping location tracking`);
      console.log(`📍 User: ${user.name} (${user.id})`);
      console.log(`📍 Timestamp: ${new Date().toISOString()}`);
      
      if (locationSubscription) {
        locationSubscription.remove();
        setLocationSubscription(null);
        console.log(`✅ Location subscription removed`);
      }
      
      setIsTracking(false);
      console.log(`✅ Location tracking stopped successfully`);
      Alert.alert('Location Tracking Stopped', 'Location monitoring has been disabled');
      
    } catch (error) {
      console.error(`\n❌ MOBILE: Error stopping location tracking:`);
      console.error(`❌ User: ${user.name} (${user.id})`);
      console.error(`❌ Error: ${error.message}`);
      console.error(`❌ Timestamp: ${new Date().toISOString()}\n`);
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
    // Check if we have location data
    if (!location) {
      Alert.alert(
        'Location Required', 
        'Please get your current location first before creating a geofence. Go to Dashboard tab and tap "Get Location".',
        [
          { text: 'Cancel', style: 'cancel' },
          { 
            text: 'Get Location Now', 
            onPress: async () => {
              const coords = await getCurrentLocation();
              if (coords) {
                // Try creating geofence again after getting location
                setTimeout(() => createGeofence(), 1000);
              }
            }
          }
        ]
      );
      return;
    }

    // Reset form and open modal
    setGeofenceForm({
      name: '',
      type: 'safe',
      radius: '100'
    });
    setShowTypeDropdown(false);
    setShowGeofenceModal(true);
  };

  const handleGeofenceSubmit = async () => {
    const { name, type, radius } = geofenceForm;
    
    console.log(`\n📱 MOBILE: Geofence creation attempt`);
    console.log(`📱 Name: ${name}`);
    console.log(`📱 Type: ${type}`);
    console.log(`📱 Radius: ${radius}m`);
    console.log(`📱 Location: ${location ? `${location.latitude}, ${location.longitude}` : 'Not available'}`);
    console.log(`📱 User ID: ${user ? user.id : 'Not logged in'}`);
    console.log(`📱 Timestamp: ${new Date().toISOString()}`);
    
    // Validate form
    if (!name.trim()) {
      console.log(`❌ Validation failed: Geofence name is required`);
      Alert.alert('Error', 'Please enter a geofence name');
      return;
    }
    
    if (!radius || isNaN(radius) || parseInt(radius) <= 0) {
      console.log(`❌ Validation failed: Invalid radius`);
      Alert.alert('Error', 'Please enter a valid radius (in meters)');
      return;
    }

    try {
      console.log(`📱 Sending geofence creation request to backend...`);
      
      const response = await axios.post(`${API_BASE_URL}/geofence/create`, {
        userId: user.id,
        name: name.trim(),
        type,
        center: location,
        radius: parseInt(radius),
        description: `${type} zone`
      });

      console.log(`✅ Geofence created successfully:`, response.data);
      console.log(`✅ Geofence ID: ${response.data.geofence.id}`);
      Alert.alert('Success', 'Geofence created successfully!');
      
      // Close modal and reload geofences list
      setShowGeofenceModal(false);
      setShowTypeDropdown(false);
      
      console.log(`📱 Reloading geofences list...`);
      await loadGeofences();
      console.log(`✅ Geofence creation process completed successfully\n`);
    } catch (error) {
      console.error(`\n❌ MOBILE: Geofence creation error:`);
      console.error(`❌ Name: ${name}`);
      console.error(`❌ Type: ${type}`);
      console.error(`❌ Radius: ${radius}`);
      console.error(`❌ Error: ${error.message}`);
      console.error(`❌ Response: ${error.response?.data || 'No response data'}`);
      console.error(`❌ Timestamp: ${new Date().toISOString()}\n`);
      
      // Show specific error message
      const errorMessage = error.response?.data?.error || 'Failed to create geofence';
      Alert.alert('Error', `${errorMessage}. Please try again.`);
    }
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

  const loadHeatmapData = async () => {
    // Check if we have location data
    if (!location) {
      Alert.alert(
        'Location Required', 
        'Please enable location services and get your current location first. Go to Dashboard tab and tap "Get Location".',
        [
          { text: 'Cancel', style: 'cancel' },
          { 
            text: 'Get Location Now', 
            onPress: async () => {
              const coords = await getCurrentLocation();
              if (coords) {
                // Try loading heatmap data again after getting location
                setTimeout(() => loadHeatmapData(), 1000);
              }
            }
          }
        ]
      );
      return;
    }

    try {
      console.log(`🗺️ Loading heatmap data for location: ${location.latitude}, ${location.longitude}`);
      
      const response = await axios.get(`${API_BASE_URL}/crime/heatmap`, {
        params: {
          latitude: location.latitude,
          longitude: location.longitude,
          radius: 5000 // 5km radius
        }
      });
      
      setHeatmapData(response.data.heatmapData);
      console.log(`✅ Loaded ${response.data.totalCrimes} crime reports for heatmap`);
      
      Alert.alert(
        'Heatmap Data Loaded', 
        `Found ${response.data.totalCrimes} crime incidents in your area`
      );
    } catch (error) {
      console.error('❌ Error loading heatmap data:', error);
      Alert.alert('Error', 'Failed to load heatmap data. Please check your internet connection and try again.');
    }
  };

  const loadHSRHeatmapData = async () => {
    try {
      console.log(`🏙️ Loading HSR Layout heatmap data...`);
      
      // HSR Layout coordinates (Bengaluru)
      const hsrLatitude = 12.9141;
      const hsrLongitude = 77.6382;
      
      const response = await axios.get(`${API_BASE_URL}/crime/heatmap`, {
        params: {
          latitude: hsrLatitude,
          longitude: hsrLongitude,
          radius: 3000 // 3km radius for HSR Layout
        }
      });
      
      setHeatmapData(response.data.heatmapData);
      console.log(`✅ Loaded ${response.data.totalCrimes} HSR crime reports for heatmap`);
      
      Alert.alert(
        'HSR Layout Heatmap Loaded', 
        `Found ${response.data.totalCrimes} crime incidents in HSR Layout, Bengaluru (560068)`
      );
    } catch (error) {
      console.error('❌ Error loading HSR heatmap data:', error);
      Alert.alert('Error', 'Failed to load HSR Layout heatmap data. Please check your internet connection and try again.');
    }
  };

  // HERE API Functions
  const getHereAddress = async (lat, lng) => {
    try {
      setHereLoading(true);
      console.log(`🗺️ MOBILE: Getting HERE address for ${lat}, ${lng}`);
      
      const response = await axios.get(`${API_BASE_URL}/here/reverse-geocode`, {
        params: { lat, lng }
      });
      
      setHereAddress(response.data.address);
      console.log(`✅ MOBILE: HERE Address: ${response.data.address.formattedAddress}`);
      
      Alert.alert(
        'HERE Address Retrieved',
        `Address: ${response.data.address.formattedAddress}`
      );
      
      return response.data.address;
    } catch (error) {
      console.error('❌ MOBILE: HERE Reverse Geocoding error:', error);
      Alert.alert('Error', 'Failed to get address from HERE API');
      return null;
    } finally {
      setHereLoading(false);
    }
  };

  const searchNearbyPlaces = async (lat, lng, categories = 'police,hospital,fire_station') => {
    try {
      setHereLoading(true);
      console.log(`🗺️ MOBILE: Searching HERE places for ${lat}, ${lng}`);
      
      const response = await axios.get(`${API_BASE_URL}/here/nearby-places`, {
        params: { lat, lng, categories, radius: 2000 }
      });
      
      setNearbyPlaces(response.data.places);
      console.log(`✅ MOBILE: HERE Places: Found ${response.data.places.length} nearby places`);
      
      Alert.alert(
        'HERE Places Found',
        `Found ${response.data.places.length} nearby safety places`
      );
      
      return response.data.places;
    } catch (error) {
      console.error('❌ MOBILE: HERE Places search error:', error);
      Alert.alert('Error', 'Failed to search nearby places');
      return [];
    } finally {
      setHereLoading(false);
    }
  };

  const getTrafficConditions = async (lat, lng) => {
    try {
      setHereLoading(true);
      console.log(`🗺️ MOBILE: Getting HERE traffic for ${lat}, ${lng}`);
      
      const response = await axios.get(`${API_BASE_URL}/here/traffic`, {
        params: { lat, lng, radius: 3000 }
      });
      
      setTrafficConditions(response.data.traffic);
      console.log(`✅ MOBILE: HERE Traffic: Found ${response.data.traffic.length} traffic incidents`);
      
      Alert.alert(
        'HERE Traffic Conditions',
        `Found ${response.data.traffic.length} traffic incidents in your area`
      );
      
      return response.data.traffic;
    } catch (error) {
      console.error('❌ MOBILE: HERE Traffic API error:', error);
      Alert.alert('Error', 'Failed to get traffic conditions');
      return [];
    } finally {
      setHereLoading(false);
    }
  };

  const getWeatherConditions = async (lat, lng) => {
    try {
      setHereLoading(true);
      console.log(`🗺️ MOBILE: Getting HERE weather for ${lat}, ${lng}`);
      
      const response = await axios.get(`${API_BASE_URL}/here/weather`, {
        params: { lat, lng }
      });
      
      setWeatherConditions(response.data.weather);
      console.log(`✅ MOBILE: HERE Weather: ${response.data.weather.weatherDescription}`);
      
      Alert.alert(
        'HERE Weather Conditions',
        `Weather: ${response.data.weather.weatherDescription}\nTemperature: ${response.data.weather.temperature}°C\nSafety Level: ${response.data.weather.safetyLevel}`
      );
      
      return response.data.weather;
    } catch (error) {
      console.error('❌ MOBILE: HERE Weather API error:', error);
      Alert.alert('Error', 'Failed to get weather conditions');
      return null;
    } finally {
      setHereLoading(false);
    }
  };

  const getSafeRoute = async (startLat, startLng, endLat, endLng) => {
    try {
      setHereLoading(true);
      console.log(`🗺️ MOBILE: Getting HERE route from ${startLat},${startLng} to ${endLat},${endLng}`);
      
      const response = await axios.get(`${API_BASE_URL}/here/safe-route`, {
        params: { startLat, startLng, endLat, endLng, transportMode: 'car' }
      });
      
      setSafeRoute(response.data.route);
      console.log(`✅ MOBILE: HERE Route: Safety score ${response.data.route.safetyScore}`);
      
      Alert.alert(
        'HERE Safe Route',
        `Distance: ${(response.data.route.distance / 1000).toFixed(2)} km\nDuration: ${Math.round(response.data.route.duration / 60)} minutes\nSafety Score: ${response.data.route.safetyScore}/100`
      );
      
      return response.data.route;
    } catch (error) {
      console.error('❌ MOBILE: HERE Routing error:', error);
      Alert.alert('Error', 'Failed to get safe route');
      return null;
    } finally {
      setHereLoading(false);
    }
  };

  const getMapImage = async (lat, lng, zoom = 15) => {
    try {
      setHereLoading(true);
      console.log(`🗺️ MOBILE: Getting HERE map image for ${lat}, ${lng}`);
      
      const response = await axios.get(`${API_BASE_URL}/here/map-image`, {
        params: { lat, lng, zoom, width: 400, height: 300 }
      });
      
      setMapImage(response.data.mapUrl);
      console.log(`✅ MOBILE: HERE Map Image generated`);
      
      Alert.alert('HERE Map Image', 'Map image generated successfully');
      return response.data.mapUrl;
    } catch (error) {
      console.error('❌ MOBILE: HERE Map Image error:', error);
      Alert.alert('Error', 'Failed to generate map image');
      return null;
    } finally {
      setHereLoading(false);
    }
  };

  const loadAllHereData = async (lat, lng) => {
    if (!lat || !lng) {
      Alert.alert('Location Required', 'Please enable location services first');
      return;
    }

    try {
      setHereLoading(true);
      console.log(`🗺️ MOBILE: Loading all HERE API data for location: ${lat}, ${lng}`);
      
      // Load all HERE data in parallel
      const [address, places, traffic, weather, mapUrl] = await Promise.all([
        getHereAddress(lat, lng),
        searchNearbyPlaces(lat, lng),
        getTrafficConditions(lat, lng),
        getWeatherConditions(lat, lng),
        getMapImage(lat, lng)
      ]);

      console.log('✅ MOBILE: All HERE API data loaded successfully');
      
      Alert.alert(
        'HERE API Data Loaded',
        `Address: ${address?.formattedAddress}\nPlaces: ${places?.length || 0}\nTraffic: ${traffic?.length || 0}\nWeather: ${weather?.weatherDescription}`
      );
      
    } catch (error) {
      console.error('❌ MOBILE: Error loading HERE API data:', error);
      Alert.alert('Error', 'Failed to load HERE API data');
    } finally {
      setHereLoading(false);
    }
  };

  const loadGeofences = async () => {
    if (!user || !user.id) {
      console.log('⚠️ No user logged in, cannot load geofences');
      return;
    }

    console.log(`\n📱 MOBILE: Loading geofences`);
    console.log(`📱 User: ${user.name} (${user.id})`);
    console.log(`📱 Timestamp: ${new Date().toISOString()}`);

    try {
      console.log(`📱 Fetching geofences from backend...`);
      const response = await axios.get(`${API_BASE_URL}/geofence/list/${user.id}`);
      const userGeofences = response.data.geofences || [];
      
      console.log(`📱 Received ${userGeofences.length} geofences from backend`);
      userGeofences.forEach((geofence, index) => {
        console.log(`📱 Geofence ${index + 1}: ${geofence.name} (${geofence.type}) - ${geofence.radius}m radius`);
      });
      
      setGeofences(userGeofences);
      console.log(`✅ Geofences loaded successfully`);
      
      if (userGeofences.length === 0) {
        console.log(`📱 No geofences found - showing alert to user`);
        Alert.alert('No Geofences', 'You haven\'t created any geofences yet. Tap "Create Geofence" to add your first one.');
      }
      console.log(`✅ Geofence loading process completed\n`);
    } catch (error) {
      console.error(`\n❌ MOBILE: Error loading geofences:`);
      console.error(`❌ User: ${user.name} (${user.id})`);
      console.error(`❌ Error: ${error.message} ${error.stack}`);
      console.error(`❌ Response: ${error.response?.data || 'No response data'}`);
      console.error(`❌ Timestamp: ${new Date().toISOString()}\n`);
      
      Alert.alert('Error', 'Failed to load geofences. Please check your internet connection and try again.');
    }
  };

  const LoginScreen = () => (
    <View style={styles.loginContainer}>
      <Text style={styles.title}>🛡️ SafeHER</Text>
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
          <Text style={styles.headerTitle}>SafeHER Dashboard</Text>
        </View>

        {/* User Profile Section */}
        <View style={styles.userProfileSection}>
          <View style={styles.userProfileHeader}>
            <View style={styles.userAvatar}>
              <Ionicons name="person" size={30} color="#667eea" />
            </View>
            <View style={styles.userInfo}>
              <Text style={styles.userName}>{user.name}</Text>
              <Text style={styles.userEmail}>{user.email}</Text>
              <Text style={styles.userPhone}>{user.phone}</Text>
            </View>
            <TouchableOpacity 
              style={styles.logoutButton}
              onPress={() => setIsLoggedIn(false)}
            >
              <Ionicons name="log-out-outline" size={20} color="#666" />
            </TouchableOpacity>
          </View>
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
              {isTracking ? 'Geofencing Active' : 'Geofencing Off'}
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
            onPress={isTracking ? stopLocationTracking : startLocationTracking}
          >
            <Ionicons 
              name={isTracking ? "stop" : "play"} 
              size={24} 
              color="#fff" 
            />
            <Text style={styles.actionButtonText}>
              {isTracking ? 'Stop Geofencing' : 'Start Geofencing'}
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

        {/* Recent Notifications */}
        {notifications.length > 0 && (
          <View style={styles.notificationsSection}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Recent Alerts</Text>
              <TouchableOpacity onPress={() => setNotifications([])}>
                <Ionicons name="close" size={20} color="#666" />
              </TouchableOpacity>
            </View>
            {notifications.slice(0, 3).map((notification) => (
              <View key={notification.id} style={styles.notificationItem}>
                <Ionicons 
                  name={notification.type === 'unsafe' ? "warning" : "checkmark-circle"} 
                  size={20} 
                  color={notification.type === 'unsafe' ? "#F44336" : "#4CAF50"} 
                />
                <View style={styles.notificationContent}>
                  <Text style={styles.notificationMessage}>{notification.message}</Text>
                  <Text style={styles.notificationTime}>
                    {notification.timestamp.toLocaleTimeString()}
                  </Text>
                </View>
              </View>
            ))}
          </View>
        )}
      </SafeAreaView>
    </ScrollView>
  );

  const HereApiScreen = () => (
    <ScrollView style={styles.container}>
      <SafeAreaView>
        <View style={styles.header}>
          <Text style={styles.headerTitle}>SafeHER HERE APIs</Text>
          <Text style={styles.headerSubtitle}>Professional location services</Text>
        </View>

        {/* Loading Indicator */}
        {hereLoading && (
          <View style={styles.loadingContainer}>
            <Text style={styles.loadingText}>Loading HERE API data...</Text>
          </View>
        )}

        {/* Location Context */}
        {location && (
          <View style={styles.locationContext}>
            <Text style={styles.contextTitle}>📍 Current Location</Text>
            <Text style={styles.contextText}>Lat: {location.latitude.toFixed(6)}</Text>
            <Text style={styles.contextText}>Lng: {location.longitude.toFixed(6)}</Text>
            
            <TouchableOpacity 
              style={styles.actionButton} 
              onPress={() => loadAllHereData(location.latitude, location.longitude)}
              disabled={hereLoading}
            >
              <Ionicons name="rocket" size={24} color="#fff" />
              <Text style={styles.actionButtonText}>Load All HERE Data</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* HERE API Controls */}
        <View style={styles.hereControls}>
          <Text style={styles.sectionTitle}>🔧 HERE API Controls</Text>
          <View style={styles.controlsGrid}>
            <TouchableOpacity 
              style={[styles.controlButton, styles.primaryButton]} 
              onPress={() => location && getHereAddress(location.latitude, location.longitude)}
              disabled={hereLoading || !location}
            >
              <Ionicons name="home" size={20} color="#fff" />
              <Text style={styles.controlButtonText}>Get Address</Text>
            </TouchableOpacity>
            
            <TouchableOpacity 
              style={[styles.controlButton, styles.secondaryButton]} 
              onPress={() => location && searchNearbyPlaces(location.latitude, location.longitude)}
              disabled={hereLoading || !location}
            >
              <Ionicons name="medical" size={20} color="#667eea" />
              <Text style={[styles.controlButtonText, styles.secondaryButtonText]}>Find Safety Places</Text>
            </TouchableOpacity>
            
            <TouchableOpacity 
              style={[styles.controlButton, styles.tertiaryButton]} 
              onPress={() => location && getTrafficConditions(location.latitude, location.longitude)}
              disabled={hereLoading || !location}
            >
              <Ionicons name="car" size={20} color="#28a745" />
              <Text style={[styles.controlButtonText, styles.tertiaryButtonText]}>Check Traffic</Text>
            </TouchableOpacity>
            
            <TouchableOpacity 
              style={[styles.controlButton, styles.quaternaryButton]} 
              onPress={() => location && getWeatherConditions(location.latitude, location.longitude)}
              disabled={hereLoading || !location}
            >
              <Ionicons name="partly-sunny" size={20} color="#ff6b6b" />
              <Text style={[styles.controlButtonText, styles.quaternaryButtonText]}>Get Weather</Text>
            </TouchableOpacity>
            
            <TouchableOpacity 
              style={[styles.controlButton, styles.quinaryButton]} 
              onPress={() => location && getMapImage(location.latitude, location.longitude)}
              disabled={hereLoading || !location}
            >
              <Ionicons name="map" size={20} color="#9b59b6" />
              <Text style={[styles.controlButtonText, styles.quinaryButtonText]}>Generate Map</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* HERE API Results */}
        <View style={styles.hereResults}>
          {/* Address Results */}
          {hereAddress && (
            <View style={styles.resultSection}>
              <Text style={styles.resultTitle}>🏠 Address Information</Text>
              <View style={styles.addressCard}>
                <Text style={styles.addressText}>
                  <Text style={styles.label}>Address: </Text>
                  {hereAddress.formattedAddress}
                </Text>
                {hereAddress.street && (
                  <Text style={styles.addressText}>
                    <Text style={styles.label}>Street: </Text>
                    {hereAddress.street}
                  </Text>
                )}
                {hereAddress.city && (
                  <Text style={styles.addressText}>
                    <Text style={styles.label}>City: </Text>
                    {hereAddress.city}
                  </Text>
                )}
                {hereAddress.state && (
                  <Text style={styles.addressText}>
                    <Text style={styles.label}>State: </Text>
                    {hereAddress.state}
                  </Text>
                )}
                {hereAddress.postalCode && (
                  <Text style={styles.addressText}>
                    <Text style={styles.label}>Postal Code: </Text>
                    {hereAddress.postalCode}
                  </Text>
                )}
              </View>
            </View>
          )}

          {/* Nearby Places Results */}
          {nearbyPlaces.length > 0 && (
            <View style={styles.resultSection}>
              <Text style={styles.resultTitle}>🏥 Nearby Safety Places ({nearbyPlaces.length})</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <View style={styles.placesContainer}>
                  {nearbyPlaces.map((place, index) => (
                    <View key={index} style={styles.placeCard}>
                      <Text style={styles.placeIcon}>{place.icon}</Text>
                      <Text style={styles.placeTitle}>{place.title}</Text>
                      <Text style={styles.placeAddress}>{place.address}</Text>
                      <Text style={styles.placeDistance}>{place.distance.toFixed(0)}m away</Text>
                      <Text style={styles.placeCategory}>{place.category}</Text>
                      {place.phone && (
                        <Text style={styles.placePhone}>{place.phone}</Text>
                      )}
                    </View>
                  ))}
                </View>
              </ScrollView>
            </View>
          )}

          {/* Traffic Conditions */}
          {trafficConditions.length > 0 && (
            <View style={styles.resultSection}>
              <Text style={styles.resultTitle}>🚦 Traffic Conditions ({trafficConditions.length} incidents)</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <View style={styles.trafficContainer}>
                  {trafficConditions.map((incident, index) => (
                    <View key={index} style={styles.trafficCard}>
                      <View style={styles.trafficSeverity}>
                        <Text style={styles.trafficSeverityText}>{incident.severity}</Text>
                      </View>
                      <Text style={styles.trafficType}>{incident.type}</Text>
                      <Text style={styles.trafficDescription}>{incident.description}</Text>
                      <Text style={styles.trafficTime}>
                        {new Date(incident.startTime).toLocaleString()}
                      </Text>
                    </View>
                  ))}
                </View>
              </ScrollView>
            </View>
          )}

          {/* Weather Conditions */}
          {weatherConditions && (
            <View style={styles.resultSection}>
              <Text style={styles.resultTitle}>🌤️ Weather Conditions</Text>
              <View style={styles.weatherCard}>
                <Text style={styles.weatherMain}>{weatherConditions.weatherDescription}</Text>
                <Text style={styles.weatherDetail}>
                  <Text style={styles.label}>Temperature: </Text>
                  {weatherConditions.temperature}°C
                </Text>
                <Text style={styles.weatherDetail}>
                  <Text style={styles.label}>Humidity: </Text>
                  {weatherConditions.humidity}%
                </Text>
                <Text style={styles.weatherDetail}>
                  <Text style={styles.label}>Wind Speed: </Text>
                  {weatherConditions.windSpeed} km/h
                </Text>
                <Text style={styles.weatherDetail}>
                  <Text style={styles.label}>Visibility: </Text>
                  {weatherConditions.visibility} m
                </Text>
                <Text style={styles.weatherDetail}>
                  <Text style={styles.label}>Safety Level: </Text>
                  <Text style={[styles.safetyLevel, styles[`safety${weatherConditions.safetyLevel}`]]}>
                    {weatherConditions.safetyLevel}
                  </Text>
                </Text>
              </View>
            </View>
          )}

          {/* Safe Route */}
          {safeRoute && (
            <View style={styles.resultSection}>
              <Text style={styles.resultTitle}>🛣️ Safe Route Information</Text>
              <View style={styles.routeCard}>
                <Text style={styles.routeDetail}>
                  <Text style={styles.label}>Distance: </Text>
                  {(safeRoute.distance / 1000).toFixed(2)} km
                </Text>
                <Text style={styles.routeDetail}>
                  <Text style={styles.label}>Duration: </Text>
                  {Math.round(safeRoute.duration / 60)} minutes
                </Text>
                <Text style={styles.routeDetail}>
                  <Text style={styles.label}>Safety Score: </Text>
                  <Text style={[styles.safetyScore, styles[`score${safeRoute.safetyScore > 80 ? 'High' : safeRoute.safetyScore > 60 ? 'Medium' : 'Low'}`]]}>
                    {safeRoute.safetyScore}/100
                  </Text>
                </Text>
                <Text style={styles.routeDetail}>
                  <Text style={styles.label}>Transport Mode: </Text>
                  {safeRoute.transportMode}
                </Text>
              </View>
            </View>
          )}

          {/* Map Image */}
          {mapImage && (
            <View style={styles.resultSection}>
              <Text style={styles.resultTitle}>🗺️ Map Visualization</Text>
              <View style={styles.mapContainer}>
                <Image source={{ uri: mapImage }} style={styles.mapImage} />
              </View>
            </View>
          )}

          {/* No Data Message */}
          {!hereAddress && nearbyPlaces.length === 0 && trafficConditions.length === 0 && !weatherConditions && !safeRoute && !mapImage && (
            <View style={styles.noDataContainer}>
              <Text style={styles.noDataIcon}>🗺️</Text>
              <Text style={styles.noDataTitle}>No HERE API Data</Text>
              <Text style={styles.noDataText}>
                Click "Load All HERE Data" to fetch comprehensive location information
              </Text>
              {!location && (
                <Text style={styles.warningText}>⚠️ Enable location services first</Text>
              )}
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
          <Text style={styles.headerTitle}>SafeHER Geofencing</Text>
        </View>

        {/* Action Buttons */}
        <View style={styles.actionButtons}>
          <TouchableOpacity style={styles.actionButton} onPress={createGeofence}>
            <Ionicons name="add-circle-outline" size={24} color="#fff" />
            <Text style={styles.actionButtonText}>Create Geofence</Text>
          </TouchableOpacity>

          <TouchableOpacity 
            style={[styles.actionButton, styles.secondaryButton]} 
            onPress={loadGeofences}
          >
            <Ionicons name="refresh" size={24} color="#667eea" />
            <Text style={[styles.actionButtonText, styles.secondaryButtonText]}>Refresh List</Text>
          </TouchableOpacity>
        </View>

        {/* Geofences List */}
        <View style={styles.geofencesSection}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Your Geofences</Text>
            <Text style={styles.geofenceCount}>
              {geofences.length} geofence{geofences.length !== 1 ? 's' : ''}
            </Text>
          </View>

          {geofences.length > 0 ? (
            <View style={styles.geofencesList}>
              {geofences.map((geofence) => (
                <View key={geofence.id} style={styles.geofenceItem}>
                  <View style={styles.geofenceHeader}>
                    <View style={styles.geofenceIcon}>
                      <Ionicons name="location" size={20} color="#667eea" />
                    </View>
                    <View style={styles.geofenceInfo}>
                      <Text style={styles.geofenceName}>{geofence.name}</Text>
                      <Text style={styles.geofenceDetails}>
                        Radius: {geofence.radius}m
                      </Text>
                      <Text style={styles.geofenceLocation}>
                        {geofence.latitude.toFixed(6)}, {geofence.longitude.toFixed(6)}
                      </Text>
                      <Text style={styles.geofenceDate}>
                        Created: {new Date(geofence.created_at).toLocaleDateString()}
                      </Text>
                    </View>
                  </View>
                  
                  <View style={styles.geofenceActions}>
                    <TouchableOpacity 
                      style={styles.geofenceActionButton}
                      onPress={() => {
                        Alert.alert(
                          'Geofence Details',
                          `Name: ${geofence.name}\nRadius: ${geofence.radius}m\nLocation: ${geofence.latitude.toFixed(4)}, ${geofence.longitude.toFixed(4)}\nCreated: ${new Date(geofence.created_at).toLocaleString()}`
                        );
                      }}
                    >
                      <Ionicons name="information-circle-outline" size={16} color="#667eea" />
                    </TouchableOpacity>
                  </View>
                </View>
              ))}
            </View>
          ) : (
            <View style={styles.emptyGeofences}>
              <Text style={styles.emptyGeofencesIcon}>🚧</Text>
              <Text style={styles.emptyGeofencesTitle}>No Geofences Yet</Text>
              <Text style={styles.emptyGeofencesText}>
                Create your first geofence to start monitoring safe zones
              </Text>
              <TouchableOpacity 
                style={styles.createFirstGeofenceButton}
                onPress={createGeofence}
              >
                <Text style={styles.createFirstGeofenceText}>Create Your First Geofence</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>

        {/* Instructions */}
        <View style={styles.instructionsContainer}>
          <Text style={styles.instructionsTitle}>How Geofencing Works</Text>
          <View style={styles.instructionsList}>
            <Text style={styles.instructionItem}>• Create virtual boundaries around important locations</Text>
            <Text style={styles.instructionItem}>• Get alerts when you enter these zones</Text>
            <Text style={styles.instructionItem}>• Perfect for home, work, school, or safe areas</Text>
            <Text style={styles.instructionItem}>• Enable location tracking to activate monitoring</Text>
          </View>
        </View>
      </SafeAreaView>
    </ScrollView>
  );

  const CrimeReportingScreen = () => (
    <ScrollView style={styles.container}>
      <SafeAreaView>
        <View style={styles.header}>
          <Text style={styles.headerTitle}>SafeHER Crime Reporting</Text>
        </View>
        
        <TouchableOpacity style={styles.actionButton} onPress={reportCrime}>
          <Ionicons name="document-text-outline" size={24} color="#fff" />
          <Text style={styles.actionButtonText}>Report Crime</Text>
        </TouchableOpacity>
        
        <Text style={styles.sectionTitle}>Report a crime anonymously or with your details</Text>
      </SafeAreaView>
    </ScrollView>
  );

  const HeatmapScreen = () => (
    <ScrollView style={styles.container}>
      <SafeAreaView>
        <View style={styles.header}>
          <Text style={styles.headerTitle}>SafeHER Crime Heatmap</Text>
        </View>

        {/* Location Context */}
        {location && (
          <View style={styles.locationContext}>
            <Text style={styles.contextTitle}>📍 Current Location</Text>
            <Text style={styles.contextText}>Lat: {location.latitude.toFixed(6)}</Text>
            <Text style={styles.contextText}>Lng: {location.longitude.toFixed(6)}</Text>
            <Text style={styles.contextText}>Searching within 5km radius</Text>
          </View>
        )}

        {/* HSR Layout Context */}
        <View style={styles.locationContext}>
          <Text style={styles.contextTitle}>🏙️ HSR Layout, Bengaluru</Text>
          <Text style={styles.contextText}>Pin Code: 560068</Text>
          <Text style={styles.contextText}>Lat: 12.9141, Lng: 77.6382</Text>
          <Text style={styles.contextText}>Searching within 3km radius</Text>
        </View>

        {/* HSR Layout Button */}
        <TouchableOpacity style={styles.actionButton} onPress={loadHSRHeatmapData}>
          <Ionicons name="map" size={24} color="#fff" />
          <Text style={styles.actionButtonText}>Load HSR Layout Heatmap</Text>
        </TouchableOpacity>

        {/* Load Current Location Data Button */}
        <TouchableOpacity 
          style={[styles.actionButton, styles.secondaryButton]} 
          onPress={loadHeatmapData}
        >
          <Ionicons name="refresh" size={24} color="#667eea" />
          <Text style={[styles.actionButtonText, styles.secondaryButtonText]}>Load Current Location Data</Text>
        </TouchableOpacity>

        {/* Get Location Button */}
        <TouchableOpacity 
          style={[styles.actionButton, styles.tertiaryButton]} 
          onPress={getCurrentLocation}
        >
          <Ionicons name="location" size={24} color="#28a745" />
          <Text style={[styles.actionButtonText, styles.tertiaryButtonText]}>Get Current Location</Text>
        </TouchableOpacity>

        {/* Data Status */}
        <View style={styles.dataStatus}>
          <Text style={styles.statusText}>
            {heatmapData.length > 0 ? `${heatmapData.length} incidents found` : 'No data loaded'}
          </Text>
        </View>

        {heatmapData.length > 0 ? (
          <View style={styles.heatmapContainer}>
            {/* Legend */}
            <View style={styles.legendContainer}>
              <Text style={styles.legendTitle}>Crime Severity Legend</Text>
              <View style={styles.legendItems}>
                <View style={styles.legendItem}>
                  <View style={[styles.legendColor, styles.highSeverity]} />
                  <Text style={styles.legendText}>High (Assault)</Text>
                </View>
                <View style={styles.legendItem}>
                  <View style={[styles.legendColor, styles.mediumSeverity]} />
                  <Text style={styles.legendText}>Medium (Harassment/Stalking)</Text>
                </View>
                <View style={styles.legendItem}>
                  <View style={[styles.legendColor, styles.lowSeverity]} />
                  <Text style={styles.legendText}>Low (Other)</Text>
                </View>
              </View>
            </View>

            {/* Heatmap Points */}
            <View style={styles.heatmapGrid}>
              {heatmapData.map((crime, index) => (
                <TouchableOpacity
                  key={index}
                  style={[
                    styles.heatmapPoint,
                    crime.weight === 3 ? styles.highSeverity : 
                    crime.weight === 2 ? styles.mediumSeverity : styles.lowSeverity
                  ]}
                  onPress={() => {
                    Alert.alert(
                      'Crime Details',
                      `Type: ${crime.crimeType}\nDate: ${new Date(crime.timestamp).toLocaleDateString()}\nLocation: ${crime.lat.toFixed(4)}, ${crime.lng.toFixed(4)}`
                    );
                  }}
                >
                  <Text style={styles.crimeTypeText}>{crime.crimeType}</Text>
                  <Text style={styles.crimeDateText}>
                    {new Date(crime.timestamp).toLocaleDateString()}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {/* Statistics */}
            <View style={styles.statsContainer}>
              <Text style={styles.statsTitle}>Crime Statistics</Text>
              <View style={styles.statsGrid}>
                <View style={styles.statItem}>
                  <Text style={styles.statNumber}>
                    {heatmapData.filter(c => c.weight === 3).length}
                  </Text>
                  <Text style={styles.statLabel}>High Severity</Text>
                </View>
                <View style={styles.statItem}>
                  <Text style={styles.statNumber}>
                    {heatmapData.filter(c => c.weight === 2).length}
                  </Text>
                  <Text style={styles.statLabel}>Medium Severity</Text>
                </View>
                <View style={styles.statItem}>
                  <Text style={styles.statNumber}>
                    {heatmapData.filter(c => c.weight === 1).length}
                  </Text>
                  <Text style={styles.statLabel}>Low Severity</Text>
                </View>
                <View style={styles.statItem}>
                  <Text style={styles.statNumber}>{heatmapData.length}</Text>
                  <Text style={styles.statLabel}>Total Incidents</Text>
                </View>
              </View>
            </View>
          </View>
        ) : (
          <View style={styles.noDataContainer}>
            <Text style={styles.noDataIcon}>🗺️</Text>
            <Text style={styles.noDataTitle}>No Heatmap Data</Text>
            <Text style={styles.noDataText}>
              Click "Load Heatmap Data" to view crime incidents in your area
            </Text>
            {!location && (
              <Text style={styles.warningText}>⚠️ Enable location services first</Text>
            )}
          </View>
        )}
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
      
      <TouchableOpacity
        style={[styles.tab, activeTab === 'heatmap' && styles.activeTab]}
        onPress={() => setActiveTab('heatmap')}
      >
        <Ionicons name="map-outline" size={24} color={activeTab === 'heatmap' ? '#667eea' : '#666'} />
        <Text style={[styles.tabText, activeTab === 'heatmap' && styles.activeTabText]}>Heatmap</Text>
      </TouchableOpacity>
      
      <TouchableOpacity
        style={[styles.tab, activeTab === 'here' && styles.activeTab]}
        onPress={() => setActiveTab('here')}
      >
        <Ionicons name="location-outline" size={24} color={activeTab === 'here' ? '#667eea' : '#666'} />
        <Text style={[styles.tabText, activeTab === 'here' && styles.activeTabText]}>HERE APIs</Text>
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
      {activeTab === 'heatmap' && <HeatmapScreen />}
      {activeTab === 'here' && <HereApiScreen />}
      <TabBar />
      
      {/* Geofence Creation Modal */}
      <Modal
        visible={showGeofenceModal}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setShowGeofenceModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Create SafeHER Geofence</Text>
              <TouchableOpacity 
                onPress={() => {
                  setShowGeofenceModal(false);
                  setShowTypeDropdown(false);
                }}
                style={styles.modalCloseButton}
              >
                <Ionicons name="close" size={24} color="#666" />
              </TouchableOpacity>
            </View>
            
            <View style={styles.modalBody}>
              <Text style={styles.modalLabel}>Geofence Name</Text>
              <TextInput
                style={styles.modalInput}
                value={geofenceForm.name}
                onChangeText={(text) => setGeofenceForm({...geofenceForm, name: text})}
                placeholder="e.g., Home, Work, School"
                placeholderTextColor="#999"
              />
              
              <Text style={styles.modalLabel}>Type</Text>
              <TouchableOpacity 
                style={styles.dropdownButton}
                onPress={() => setShowTypeDropdown(!showTypeDropdown)}
              >
                <Text style={styles.dropdownButtonText}>
                  {geofenceTypes.find(type => type.value === geofenceForm.type)?.label || 'Select Type'}
                </Text>
                <Ionicons 
                  name={showTypeDropdown ? "chevron-up" : "chevron-down"} 
                  size={20} 
                  color="#666" 
                />
              </TouchableOpacity>
              
              {showTypeDropdown && (
                <View style={styles.dropdownList}>
                  {geofenceTypes.map((type) => (
                    <TouchableOpacity
                      key={type.value}
                      style={styles.dropdownItem}
                      onPress={() => {
                        setGeofenceForm({...geofenceForm, type: type.value});
                        setShowTypeDropdown(false);
                      }}
                    >
                      <Text style={styles.dropdownItemText}>{type.label}</Text>
                      {geofenceForm.type === type.value && (
                        <Ionicons name="checkmark" size={20} color="#667eea" />
                      )}
                    </TouchableOpacity>
                  ))}
                </View>
              )}
              
              <Text style={styles.modalLabel}>Radius (meters)</Text>
              <TextInput
                style={styles.modalInput}
                value={geofenceForm.radius}
                onChangeText={(text) => setGeofenceForm({...geofenceForm, radius: text})}
                placeholder="100"
                placeholderTextColor="#999"
                keyboardType="numeric"
              />
              
              {location && (
                <View style={styles.locationInfo}>
                  <Text style={styles.locationLabel}>📍 Current Location:</Text>
                  <Text style={styles.locationText}>
                    {location.latitude.toFixed(6)}, {location.longitude.toFixed(6)}
                  </Text>
                </View>
              )}
            </View>
            
            <View style={styles.modalFooter}>
              <TouchableOpacity 
                style={[styles.modalButton, styles.cancelButton]}
                onPress={() => {
                  setShowGeofenceModal(false);
                  setShowTypeDropdown(false);
                }}
              >
                <Text style={styles.cancelButtonText}>Cancel</Text>
              </TouchableOpacity>
              
              <TouchableOpacity 
                style={[styles.modalButton, styles.submitButton]}
                onPress={handleGeofenceSubmit}
              >
                <Text style={styles.submitButtonText}>Create Geofence</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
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
    backgroundColor: '#667eea', // Default blue background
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
  secondaryButton: {
    backgroundColor: '#f8f9fa',
    borderWidth: 2,
    borderColor: '#667eea',
    marginTop: 10,
  },
  actionButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
    marginLeft: 8,
  },
  secondaryButtonText: {
    color: '#667eea',
  },
  tertiaryButton: {
    backgroundColor: '#f8f9fa',
    borderWidth: 2,
    borderColor: '#28a745',
    marginTop: 10,
  },
  tertiaryButtonText: {
    color: '#28a745',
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
  // Heatmap Styles
  locationContext: {
    backgroundColor: '#e3f2fd',
    padding: 15,
    margin: 20,
    borderRadius: 10,
    borderLeftWidth: 4,
    borderLeftColor: '#2196f3',
  },
  contextTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1976d2',
    marginBottom: 8,
  },
  contextText: {
    fontSize: 14,
    color: '#424242',
    marginBottom: 4,
  },
  dataStatus: {
    backgroundColor: '#f8f9fa',
    padding: 12,
    margin: 20,
    borderRadius: 8,
    alignItems: 'center',
  },
  statusText: {
    fontSize: 14,
    color: '#666',
    fontWeight: '500',
  },
  heatmapContainer: {
    backgroundColor: '#fff',
    margin: 20,
    borderRadius: 10,
    padding: 15,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  legendContainer: {
    marginBottom: 20,
  },
  legendTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 12,
  },
  legendItems: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-around',
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  legendColor: {
    width: 16,
    height: 16,
    borderRadius: 8,
    marginRight: 8,
  },
  legendText: {
    fontSize: 12,
    color: '#666',
  },
  highSeverity: {
    backgroundColor: '#f44336',
  },
  mediumSeverity: {
    backgroundColor: '#ff9800',
  },
  lowSeverity: {
    backgroundColor: '#4caf50',
  },
  heatmapGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  heatmapPoint: {
    width: (width - 80) / 2,
    padding: 12,
    borderRadius: 8,
    marginBottom: 10,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 2,
    elevation: 2,
  },
  crimeTypeText: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 4,
    textAlign: 'center',
    textTransform: 'capitalize',
  },
  crimeDateText: {
    fontSize: 10,
    color: '#666',
    textAlign: 'center',
  },
  statsContainer: {
    backgroundColor: '#f8f9fa',
    padding: 15,
    borderRadius: 8,
    marginTop: 10,
  },
  statsTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 12,
    textAlign: 'center',
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-around',
  },
  statItem: {
    alignItems: 'center',
    padding: 10,
    backgroundColor: '#fff',
    borderRadius: 8,
    marginBottom: 8,
    minWidth: 70,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 1,
  },
  statNumber: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#667eea',
    marginBottom: 4,
  },
  statLabel: {
    fontSize: 10,
    color: '#666',
    textAlign: 'center',
    textTransform: 'uppercase',
  },
  noDataContainer: {
    alignItems: 'center',
    padding: 40,
    backgroundColor: '#fff',
    margin: 20,
    borderRadius: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  noDataIcon: {
    fontSize: 48,
    marginBottom: 16,
  },
  noDataTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#666',
    marginBottom: 8,
  },
  noDataText: {
    fontSize: 14,
    color: '#999',
    textAlign: 'center',
    marginBottom: 8,
  },
  warningText: {
    fontSize: 14,
    color: '#ff9800',
    fontWeight: '600',
    textAlign: 'center',
  },
  // Geofencing Styles
  geofencesSection: {
    backgroundColor: '#fff',
    margin: 20,
    borderRadius: 10,
    padding: 15,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 15,
  },
  geofenceCount: {
    fontSize: 12,
    color: '#666',
    backgroundColor: '#f8f9fa',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  geofencesList: {
    gap: 10,
  },
  geofenceItem: {
    backgroundColor: '#f8f9fa',
    borderRadius: 8,
    padding: 15,
    borderLeftWidth: 4,
    borderLeftColor: '#667eea',
    marginBottom: 10,
  },
  geofenceHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  geofenceIcon: {
    marginRight: 12,
    marginTop: 2,
  },
  geofenceInfo: {
    flex: 1,
  },
  geofenceName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 4,
  },
  geofenceDetails: {
    fontSize: 14,
    color: '#666',
    marginBottom: 2,
  },
  geofenceLocation: {
    fontSize: 12,
    color: '#999',
    fontFamily: 'monospace',
    marginBottom: 2,
  },
  geofenceDate: {
    fontSize: 12,
    color: '#999',
    fontStyle: 'italic',
  },
  geofenceActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: 10,
  },
  geofenceActionButton: {
    padding: 8,
    borderRadius: 6,
    backgroundColor: '#e3f2fd',
  },
  emptyGeofences: {
    alignItems: 'center',
    paddingVertical: 30,
  },
  emptyGeofencesIcon: {
    fontSize: 48,
    marginBottom: 16,
  },
  emptyGeofencesTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#666',
    marginBottom: 8,
  },
  emptyGeofencesText: {
    fontSize: 14,
    color: '#999',
    textAlign: 'center',
    marginBottom: 20,
    lineHeight: 20,
  },
  createFirstGeofenceButton: {
    backgroundColor: '#667eea',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 20,
  },
  createFirstGeofenceText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  instructionsContainer: {
    backgroundColor: '#e3f2fd',
    margin: 20,
    padding: 15,
    borderRadius: 10,
    borderLeftWidth: 4,
    borderLeftColor: '#2196f3',
  },
  instructionsTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1976d2',
    marginBottom: 10,
  },
  instructionsList: {
    gap: 6,
  },
  instructionItem: {
    fontSize: 14,
    color: '#424242',
    lineHeight: 20,
  },
  
  // Modal styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalContent: {
    backgroundColor: '#fff',
    borderRadius: 12,
    width: '100%',
    maxWidth: 400,
    maxHeight: '80%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#333',
  },
  modalCloseButton: {
    padding: 4,
  },
  modalBody: {
    padding: 20,
  },
  modalLabel: {
    fontSize: 14,
    fontWeight: '500',
    color: '#333',
    marginBottom: 8,
    marginTop: 16,
  },
  modalInput: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    backgroundColor: '#f9f9f9',
  },
  dropdownButton: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    padding: 12,
    backgroundColor: '#f9f9f9',
  },
  dropdownButtonText: {
    fontSize: 16,
    color: '#333',
  },
  dropdownList: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    backgroundColor: '#fff',
    marginTop: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  dropdownItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  dropdownItemText: {
    fontSize: 16,
    color: '#333',
  },
  locationInfo: {
    marginTop: 16,
    padding: 12,
    backgroundColor: '#f0f8ff',
    borderRadius: 8,
    borderLeftWidth: 4,
    borderLeftColor: '#667eea',
  },
  locationLabel: {
    fontSize: 12,
    fontWeight: '500',
    color: '#667eea',
    marginBottom: 4,
  },
  locationText: {
    fontSize: 14,
    color: '#333',
    fontFamily: 'monospace',
  },
  modalFooter: {
    flexDirection: 'row',
    padding: 20,
    borderTopWidth: 1,
    borderTopColor: '#e0e0e0',
    gap: 12,
  },
  modalButton: {
    flex: 1,
    padding: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  cancelButton: {
    backgroundColor: '#f5f5f5',
    borderWidth: 1,
    borderColor: '#ddd',
  },
  submitButton: {
    backgroundColor: '#667eea',
  },
  cancelButtonText: {
    fontSize: 16,
    fontWeight: '500',
    color: '#666',
  },
  submitButtonText: {
    fontSize: 16,
    fontWeight: '500',
    color: '#fff',
  },
  
  // Notification styles
  notificationsSection: {
    margin: 20,
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  notificationItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  notificationContent: {
    flex: 1,
    marginLeft: 12,
  },
  notificationMessage: {
    fontSize: 14,
    fontWeight: '500',
    color: '#333',
    marginBottom: 2,
  },
  notificationTime: {
    fontSize: 12,
    color: '#666',
  },
  
  // User profile styles
  userProfileSection: {
    margin: 20,
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  userProfileHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  userAvatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#f0f8ff',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  userInfo: {
    flex: 1,
  },
  userName: {
    fontSize: 18,
    fontWeight: '600',
    color: '#333',
    marginBottom: 2,
  },
  userEmail: {
    fontSize: 14,
    color: '#666',
    marginBottom: 1,
  },
  userPhone: {
    fontSize: 14,
    color: '#666',
  },
  logoutButton: {
    padding: 8,
    borderRadius: 8,
    backgroundColor: '#f5f5f5',
  },
  
  // HERE API Styles
  headerSubtitle: {
    fontSize: 14,
    color: '#666',
    marginTop: 4,
  },
  loadingContainer: {
    backgroundColor: '#3498db',
    padding: 12,
    borderRadius: 8,
    margin: 16,
    alignItems: 'center',
  },
  loadingText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  hereControls: {
    backgroundColor: '#f8f9fa',
    padding: 16,
    borderRadius: 12,
    margin: 16,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#333',
    marginBottom: 12,
  },
  controlsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  controlButton: {
    width: '48%',
    padding: 12,
    borderRadius: 8,
    alignItems: 'center',
    marginBottom: 8,
    flexDirection: 'row',
    justifyContent: 'center',
  },
  primaryButton: {
    backgroundColor: '#667eea',
  },
  quaternaryButton: {
    backgroundColor: '#f8f9fa',
    borderWidth: 2,
    borderColor: '#ff6b6b',
  },
  quinaryButton: {
    backgroundColor: '#f8f9fa',
    borderWidth: 2,
    borderColor: '#9b59b6',
  },
  controlButtonText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '600',
    marginLeft: 4,
  },
  quaternaryButtonText: {
    color: '#ff6b6b',
  },
  quinaryButtonText: {
    color: '#9b59b6',
  },
  hereResults: {
    padding: 16,
  },
  resultSection: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  resultTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 12,
    borderBottomWidth: 2,
    borderBottomColor: '#3498db',
    paddingBottom: 8,
  },
  addressCard: {
    backgroundColor: '#e8f4f8',
    padding: 12,
    borderRadius: 8,
    borderLeftWidth: 4,
    borderLeftColor: '#3498db',
  },
  addressText: {
    fontSize: 14,
    color: '#333',
    marginBottom: 4,
  },
  label: {
    fontWeight: '600',
    color: '#2c3e50',
  },
  placesContainer: {
    flexDirection: 'row',
  },
  placeCard: {
    backgroundColor: '#f8f9fa',
    borderRadius: 8,
    padding: 12,
    marginRight: 12,
    width: 200,
    borderLeftWidth: 4,
    borderLeftColor: '#27ae60',
  },
  placeIcon: {
    fontSize: 24,
    textAlign: 'center',
    marginBottom: 8,
  },
  placeTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#333',
    marginBottom: 4,
  },
  placeAddress: {
    fontSize: 12,
    color: '#666',
    marginBottom: 4,
  },
  placeDistance: {
    fontSize: 12,
    color: '#27ae60',
    fontWeight: '600',
    marginBottom: 4,
  },
  placeCategory: {
    fontSize: 12,
    color: '#666',
    marginBottom: 4,
  },
  placePhone: {
    fontSize: 12,
    color: '#3498db',
    fontWeight: '600',
  },
  trafficContainer: {
    flexDirection: 'row',
  },
  trafficCard: {
    backgroundColor: '#fff5f5',
    borderRadius: 8,
    padding: 12,
    marginRight: 12,
    width: 200,
    borderLeftWidth: 4,
    borderLeftColor: '#e74c3c',
  },
  trafficSeverity: {
    backgroundColor: '#e74c3c',
    padding: 4,
    borderRadius: 4,
    marginBottom: 8,
    alignItems: 'center',
  },
  trafficSeverityText: {
    color: '#fff',
    fontSize: 10,
    fontWeight: 'bold',
    textTransform: 'uppercase',
  },
  trafficType: {
    fontSize: 14,
    fontWeight: '600',
    color: '#333',
    marginBottom: 4,
  },
  trafficDescription: {
    fontSize: 12,
    color: '#666',
    marginBottom: 4,
  },
  trafficTime: {
    fontSize: 12,
    color: '#e74c3c',
    fontWeight: '600',
  },
  weatherCard: {
    backgroundColor: '#74b9ff',
    borderRadius: 12,
    padding: 16,
  },
  weatherMain: {
    fontSize: 18,
    fontWeight: '600',
    color: '#fff',
    marginBottom: 12,
  },
  weatherDetail: {
    fontSize: 14,
    color: '#fff',
    marginBottom: 6,
  },
  safetyLevel: {
    padding: 4,
    borderRadius: 4,
    fontWeight: 'bold',
    textTransform: 'uppercase',
  },
  safetygood: {
    backgroundColor: '#27ae60',
    color: '#fff',
  },
  safetymoderate: {
    backgroundColor: '#f39c12',
    color: '#fff',
  },
  safetypoor: {
    backgroundColor: '#e74c3c',
    color: '#fff',
  },
  routeCard: {
    backgroundColor: '#f0f8ff',
    padding: 12,
    borderRadius: 8,
    borderLeftWidth: 4,
    borderLeftColor: '#9b59b6',
  },
  routeDetail: {
    fontSize: 14,
    color: '#333',
    marginBottom: 6,
  },
  safetyScore: {
    padding: 4,
    borderRadius: 4,
    fontWeight: 'bold',
  },
  scoreHigh: {
    backgroundColor: '#27ae60',
    color: '#fff',
  },
  scoreMedium: {
    backgroundColor: '#f39c12',
    color: '#fff',
  },
  scoreLow: {
    backgroundColor: '#e74c3c',
    color: '#fff',
  },
  mapContainer: {
    alignItems: 'center',
  },
  mapImage: {
    width: '100%',
    height: 200,
    borderRadius: 8,
  },
});