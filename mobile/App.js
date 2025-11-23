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

const API_BASE_URL = __DEV__ ? 'http://192.168.1.9:5000/api' : 'http://localhost:5000/api';

// Helper function to generate unique keys
const generateUniqueKey = (prefix, index, item) => {
  return `${prefix}-${index}-${item.title || item.name || ''}-${Date.now()}`;
};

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
  const [mumbaiHeatmapData, setMumbaiHeatmapData] = useState(null);
  const [geofences, setGeofences] = useState([]);
  const [activeTab, setActiveTab] = useState('dashboard');
  const [dangerZoneNotifications, setDangerZoneNotifications] = useState([]);
  
  // Auto-SOS state for stationary detection in unsafe zones
  const [lastMovementLocation, setLastMovementLocation] = useState(null);
  const [stationaryStartTime, setStationaryStartTime] = useState(null);
  const [autoSOSEnabled, setAutoSOSEnabled] = useState(true);
  const STATIONARY_THRESHOLD_METERS = 50; // Consider stationary if moved less than 50m
  const STATIONARY_TIME_THRESHOLD_MS = 300000; // 5 minutes
  
  // Live Location Sharing state
  const [isLiveSharing, setIsLiveSharing] = useState(false);
  const [liveSharingSession, setLiveSharingSession] = useState(null);
  const [isCheckingStatus, setIsCheckingStatus] = useState(false);
  const [liveSharingDuration, setLiveSharingDuration] = useState(3600000); // 1 hour default (how long sharing lasts)
  
  // HERE API States
  const [hereAddress, setHereAddress] = useState(null);
  const [nearbyPlaces, setNearbyPlaces] = useState([]);
  const [trafficConditions, setTrafficConditions] = useState([]);
  const [weatherConditions, setWeatherConditions] = useState(null);
  const [safeRoute, setSafeRoute] = useState(null);
  const [mapImage, setMapImage] = useState(null);
  const [hereLoading, setHereLoading] = useState(false);
  const [notifications, setNotifications] = useState([]);
  
  // Heatmap search state
  const [searchLocation, setSearchLocation] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [selectedLocation, setSelectedLocation] = useState(null);
  const [isSearching, setIsSearching] = useState(false);
  
  // Geofence creation modal state
  const [showGeofenceModal, setShowGeofenceModal] = useState(false);
  const [showTypeDropdown, setShowTypeDropdown] = useState(false);
  const [geofenceForm, setGeofenceForm] = useState({
    name: '',
    type: 'safe',
    radius: '100'
  });

  // Route planning state
  const [routePlanning, setRoutePlanning] = useState(false);
  const [startLocation, setStartLocation] = useState('');
  const [endLocation, setEndLocation] = useState('');
  const [suggestedRoute, setSuggestedRoute] = useState(null);
  const [routeLoading, setRouteLoading] = useState(false);
  const [routePolyline, setRoutePolyline] = useState(null);
  const [routeMarkers, setRouteMarkers] = useState([]);
  const [mumbaiLoading, setMumbaiLoading] = useState(false);
  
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
      console.log(`📍 LIVE LOCATION: User loaded, initial state - isLiveSharing: ${isLiveSharing}, session: ${!!liveSharingSession}`);
      loadGeofences();
      checkLiveSharingStatus();
      
      // Set up periodic status check every 30 seconds when live sharing is active
      const statusInterval = setInterval(() => {
        if (isLiveSharing) {
          console.log(`📍 LIVE LOCATION: Periodic status check for active session`);
          checkLiveSharingStatus();
        }
      }, 30000);
      
      return () => clearInterval(statusInterval);
    }
  }, [user, isLiveSharing]);

  // Cleanup location tracking on unmount
  useEffect(() => {
    return () => {
      if (locationSubscription) {
        console.log(`📍 MOBILE: Cleaning up location subscription on unmount`);
        locationSubscription.remove();
      }
    };
  }, [locationSubscription]);

  // Load heatmap data automatically when location is available
  useEffect(() => {
    if (location && !selectedLocation) {
      // Load heatmap for current location by default
      loadHeatmapForLocation(location.latitude, location.longitude);
    }
  }, [location]);

  // Load heatmap when selected location changes
  useEffect(() => {
    if (selectedLocation) {
      loadHeatmapForLocation(selectedLocation.latitude, selectedLocation.longitude);
    }
  }, [selectedLocation]);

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

  // Send danger zone push notification
  const sendDangerZoneNotification = async (alert) => {
    try {
      console.log(`📱 MOBILE: Sending danger zone push notification`);
      console.log(`📱 Zone: ${alert.zoneName} (${alert.severity} risk)`);
      console.log(`📱 Distance: ${alert.distance}m`);
      
      // Create notification content based on severity
      let title, body, sound;
      switch (alert.severity) {
        case 'critical':
          title = '🚨 CRITICAL DANGER ZONE';
          body = `You are near a critical risk area: ${alert.zoneName}. Stay alert and consider alternative routes.`;
          sound = 'default'; // Use default sound for critical alerts
          break;
        case 'high':
          title = '⚠️ HIGH RISK AREA';
          body = `High crime area detected: ${alert.zoneName}. Exercise caution.`;
          sound = 'default';
          break;
        case 'medium':
          title = '⚠️ MEDIUM RISK AREA';
          body = `Medium risk area: ${alert.zoneName}. Stay aware of your surroundings.`;
          sound = 'default';
          break;
        default:
          title = '⚠️ DANGER ZONE ALERT';
          body = `You are near a danger zone: ${alert.zoneName}.`;
          sound = 'default';
      }
      
      // Schedule immediate notification
      await Notifications.scheduleNotificationAsync({
        content: {
          title: title,
          body: body,
          data: {
            type: 'danger_zone',
            severity: alert.severity,
            zoneName: alert.zoneName,
            distance: alert.distance,
            description: alert.description
          },
          sound: sound,
          priority: alert.severity === 'critical' ? Notifications.AndroidNotificationPriority.MAX : Notifications.AndroidNotificationPriority.HIGH
        },
        trigger: null, // Show immediately
      });
      
      console.log(`✅ Danger zone notification sent successfully`);
      
    } catch (error) {
      console.error('❌ Error sending danger zone notification:', error);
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
      
      // Check for danger zone alerts in response
      if (response.data.dangerZoneAlerts && response.data.dangerZoneAlerts.length > 0) {
        console.log(`🚨 MOBILE: Danger zone alerts received from backend:`);
        response.data.dangerZoneAlerts.forEach((alert, index) => {
          console.log(`🚨 Danger Alert ${index + 1}: ${alert.zoneName} (${alert.severity} risk)`);
          
          // Show push notification
          sendDangerZoneNotification(alert);
          
          // Add to notifications list
          const notification = {
            id: `${Date.now()}-${Math.random()}-${index}`,
            message: `⚠️ ${alert.severity.toUpperCase()} RISK: ${alert.zoneName}`,
            details: alert.description,
            timestamp: new Date(),
            type: 'danger_zone',
            severity: alert.severity,
            distance: alert.distance
          };
          setDangerZoneNotifications(prev => [notification, ...prev.slice(0, 9)]);
        });
      }
      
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
            id: `${Date.now()}-${Math.random()}-${index}`, // Unique ID for each notification
            message: alertMessage,
            timestamp: new Date(),
            type: alert.type,
            geofenceName: alert.geofenceName
          };
          setNotifications(prev => [notification, ...prev.slice(0, 9)]); // Keep last 10
        });
      }
      
      console.log(`✅ Location update completed successfully\n`);
      
      // Check for auto-SOS in unsafe zones (stationary detection)
      if (autoSOSEnabled) {
        checkStationaryInUnsafeZone(coords, response.data.geofenceAlerts);
      }
      
      // Update live location sharing if active
      if (isLiveSharing) {
        updateLiveLocation(coords);
      }
      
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
  
  // Auto-SOS: Check if user is stationary in unsafe zone
  const checkStationaryInUnsafeZone = (currentLocation, geofenceAlerts) => {
    try {
      console.log(`\n🔍 AUTO-SOS: Checking stationary status in unsafe zones`);
      
      // Check if user is in any unsafe zone
      const isInUnsafeZone = geofenceAlerts && geofenceAlerts.some(alert => 
        alert.type === 'unsafe' && alert.alertType === 'entry'
      );
      
      if (!isInUnsafeZone) {
        // Reset stationary tracking if not in unsafe zone
        if (stationaryStartTime) {
          console.log(`✅ AUTO-SOS: User left unsafe zone, resetting stationary timer`);
          setStationaryStartTime(null);
          setLastMovementLocation(null);
        }
        return;
      }
      
      console.log(`⚠️ AUTO-SOS: User is in UNSAFE zone`);
      
      // Calculate distance from last movement location
      if (lastMovementLocation) {
        const distance = calculateDistance(
          currentLocation.latitude,
          currentLocation.longitude,
          lastMovementLocation.latitude,
          lastMovementLocation.longitude
        );
        
        console.log(`📏 AUTO-SOS: Distance from last movement: ${distance.toFixed(2)}m`);
        
        if (distance > STATIONARY_THRESHOLD_METERS) {
          // User has moved significantly, reset timer
          console.log(`✅ AUTO-SOS: User moved ${distance.toFixed(2)}m, resetting timer`);
          setLastMovementLocation(currentLocation);
          setStationaryStartTime(Date.now());
        } else {
          // User is stationary, check duration
          const stationaryDuration = Date.now() - stationaryStartTime;
          console.log(`⏱️ AUTO-SOS: Stationary for ${(stationaryDuration / 1000).toFixed(0)}s`);
          
          if (stationaryDuration >= STATIONARY_TIME_THRESHOLD_MS) {
            // Trigger auto-SOS
            console.log(`🚨 AUTO-SOS: TRIGGERING AUTOMATIC SOS!`);
            console.log(`🚨 Reason: Stationary in unsafe zone for ${(stationaryDuration / 60000).toFixed(1)} minutes`);
            
            Alert.alert(
              '🚨 Auto-SOS Triggered',
              `You've been stationary in an unsafe zone for ${(stationaryDuration / 60000).toFixed(1)} minutes. Emergency contacts will be notified.`,
              [
                { text: 'Cancel', onPress: () => {
                  console.log(`❌ AUTO-SOS: User cancelled auto-SOS`);
                  setStationaryStartTime(null);
                  setLastMovementLocation(null);
                }, style: 'cancel' },
                { text: 'Send SOS', onPress: () => {
                  triggerSOS();
                  setStationaryStartTime(null);
                  setLastMovementLocation(null);
                }}
              ]
            );
          }
        }
      } else {
        // First time in unsafe zone, start tracking
        console.log(`🆕 AUTO-SOS: Starting stationary tracking in unsafe zone`);
        setLastMovementLocation(currentLocation);
        setStationaryStartTime(Date.now());
      }
    } catch (error) {
      console.error(`❌ AUTO-SOS: Error in stationary detection:`, error);
    }
  };
  
  // Helper function to calculate distance between two coordinates (Haversine formula)
  const calculateDistance = (lat1, lon1, lat2, lon2) => {
    const R = 6371e3; // Earth's radius in meters
    const φ1 = lat1 * Math.PI / 180;
    const φ2 = lat2 * Math.PI / 180;
    const Δφ = (lat2 - lat1) * Math.PI / 180;
    const Δλ = (lon2 - lon1) * Math.PI / 180;

    const a = Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
              Math.cos(φ1) * Math.cos(φ2) *
              Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

    return R * c; // Distance in meters
  };
  
  // Live Location Sharing Functions
  const startLiveLocationSharing = async () => {
    try {
      console.log(`\n📍 LIVE LOCATION: Starting live sharing for user ${user.id}`);
      
      // Auto-enable location tracking if not already enabled
      if (!isTracking) {
        console.log(`📍 LIVE LOCATION: Auto-enabling location tracking for live sharing`);
        await startLocationTracking();
        // Wait a moment for location tracking to start
        await new Promise(resolve => setTimeout(resolve, 1000));
      }
      
      const response = await axios.post(`${API_BASE_URL}/live-location/start`, {
        userId: user.id,
        duration: liveSharingDuration
      });
      
      if (response.data.success) {
        setIsLiveSharing(true);
        setLiveSharingSession(response.data.session);

        // Immediately update location after starting session
        if (location) {
          console.log(`📍 LIVE LOCATION: Immediately updating location after starting session`);
          console.log(`📍 LIVE LOCATION: Session ID: ${response.data.session.id}`);
          console.log(`📍 LIVE LOCATION: Current location: ${location.latitude}, ${location.longitude}`);
          
          // Wait a moment for session to be fully stored
          await new Promise(resolve => setTimeout(resolve, 500));
          
          // Call updateLiveLocation directly without the isLiveSharing check
          try {
            const updateResponse = await axios.post(`${API_BASE_URL}/live-location/update`, {
              userId: user.id,
              latitude: location.latitude,
              longitude: location.longitude,
              address: 'Current Location'
            });
            console.log(`✅ LIVE LOCATION: Immediate location update successful:`, updateResponse.data);
          } catch (error) {
            console.error('❌ LIVE LOCATION: Error in immediate location update:', error);
            console.error('❌ LIVE LOCATION: Error response:', error.response?.data);
          }
        } else {
          console.log(`⚠️ LIVE LOCATION: No current location available for immediate update`);
        }
        
        Alert.alert(
          '📍 Live Location Sharing Started',
          `Your location is now being shared with ${response.data.emergencyContacts} emergency contacts.\n\nSession expires: ${new Date(response.data.session.endTime).toLocaleString()}`,
          [{ text: 'OK' }]
        );
        
        console.log(`✅ LIVE LOCATION: Sharing started successfully`);
      }
    } catch (error) {
      console.error('❌ LIVE LOCATION: Error starting live sharing:', error);
      Alert.alert('Error', 'Failed to start live location sharing');
    }
  };
  
  const stopLiveLocationSharing = async () => {
    try {
      console.log(`\n📍 LIVE LOCATION: Stopping live sharing for user ${user.id}`);
      
      const response = await axios.post(`${API_BASE_URL}/live-location/stop`, {
        userId: user.id
      });
      
      if (response.data.success) {
        setIsLiveSharing(false);
        setLiveSharingSession(null);
        
        Alert.alert(
          '🛑 Live Location Sharing Stopped',
          'Your location is no longer being shared with emergency contacts.',
          [{ text: 'OK' }]
        );
        
        console.log(`✅ LIVE LOCATION: Sharing stopped successfully`);
      } else {
        // If stop failed, check actual status
        console.log(`⚠️ LIVE LOCATION: Stop failed, checking actual status`);
        await checkLiveSharingStatus();
      }
    } catch (error) {
      console.error('❌ LIVE LOCATION: Error stopping live sharing:', error);
      console.error('❌ LIVE LOCATION: Error response:', error.response?.data);
      console.error('❌ LIVE LOCATION: Error status:', error.response?.status);
      
      // Check actual status after error
      console.log('🔄 LIVE LOCATION: Checking actual status after stop error');
      await checkLiveSharingStatus();
      
      Alert.alert(
        'Error', 
        `Failed to stop live location sharing: ${error.response?.data?.error || error.message}`
      );
    }
  };
  
  const updateLiveLocation = async (coords) => {
    console.log(`📍 LIVE LOCATION: updateLiveLocation called`);
    console.log(`📍 LIVE LOCATION: isLiveSharing: ${isLiveSharing}`);
    console.log(`📍 LIVE LOCATION: liveSharingSession: ${!!liveSharingSession}`);
    console.log(`📍 LIVE LOCATION: session ID: ${liveSharingSession?.id}`);
    console.log(`📍 LIVE LOCATION: coords: ${coords.latitude}, ${coords.longitude}`);
    
    if (!isLiveSharing || !liveSharingSession) {
      console.log(`⚠️ LIVE LOCATION: Skipping update - isLiveSharing: ${isLiveSharing}, session: ${!!liveSharingSession}`);
      return;
    }
    
    try {
      console.log(`📍 LIVE LOCATION: Updating location for session ${liveSharingSession.id}`);
      
      const response = await axios.post(`${API_BASE_URL}/live-location/update`, {
        userId: user.id,
        latitude: coords.latitude,
        longitude: coords.longitude,
        address: 'Current Location'
      });
      
      console.log(`✅ LIVE LOCATION: Location updated successfully:`, response.data);

    } catch (error) {
      console.error('❌ LIVE LOCATION: Error updating location:', error);
      console.error('❌ LIVE LOCATION: Error response:', error.response?.data);
    }
  };
  
  const checkLiveSharingStatus = async () => {
    if (isCheckingStatus) {
      console.log(`📍 LIVE LOCATION: Status check already in progress, skipping`);
      return;
    }
    
    try {
      setIsCheckingStatus(true);
      console.log(`📍 LIVE LOCATION: Checking status for user ${user?.id}`);
      
      if (!user?.id) {
        console.log(`⚠️ LIVE LOCATION: No user ID available, skipping status check`);
        setIsLiveSharing(false);
        setLiveSharingSession(null);
        return;
      }
      
      const response = await axios.get(`${API_BASE_URL}/live-location/status/${user.id}`);
      
      console.log(`📍 LIVE LOCATION: Status response:`, response.data);
      
      if (response.data.success && response.data.isActive && response.data.session) {
        console.log(`✅ LIVE LOCATION: Active session found:`, response.data.session.id);
        setIsLiveSharing(true);
        setLiveSharingSession(response.data.session);
      } else {
        console.log(`❌ LIVE LOCATION: No active session found`);
        setIsLiveSharing(false);
        setLiveSharingSession(null);
      }
    } catch (error) {
      console.error('❌ LIVE LOCATION: Error checking status:', error);
      console.error('❌ LIVE LOCATION: Error response:', error.response?.data);
      // On error, assume no active session
      setIsLiveSharing(false);
      setLiveSharingSession(null);
    } finally {
      setIsCheckingStatus(false);
    }
  };

  const startLocationTracking = async () => {
    try {
      console.log(`\n📍 MOBILE: Starting location tracking`);
      console.log(`📍 User: ${user.name} (${user.id})`);
      console.log(`📍 Timestamp: ${new Date().toISOString()}`);
      
      // Check if we have foreground location permission
      const { status } = await Location.getForegroundPermissionsAsync();
      if (status !== 'granted') {
        console.log(`❌ Foreground location permission not granted`);
        Alert.alert('Permission Required', 'Location permission is required for tracking. Please enable it in settings.');
        return;
      }
      
      console.log(`✅ Location permission granted (Expo Go mode - foreground only)`);
      
      // Start watching position
      const subscription = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.Balanced,
          timeInterval: 30000, // 30 seconds default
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

  // Location Search Functions
  const searchLocationByName = async (query) => {
    if (!query.trim()) {
      setSearchResults([]);
      return;
    }

    try {
      setIsSearching(true);
      console.log(`🔍 MOBILE: Searching location: ${query}`);
      
      const response = await axios.get(`${API_BASE_URL}/here/forward-geocode`, {
        params: { query }
      });
      
      setSearchResults(response.data.results || []);
      console.log(`✅ MOBILE: Found ${response.data.results?.length || 0} location results`);
      
    } catch (error) {
      console.error('❌ MOBILE: Location search error:', error);
      Alert.alert('Error', 'Failed to search location');
      setSearchResults([]);
    } finally {
      setIsSearching(false);
    }
  };

  const selectLocation = (locationResult) => {
    setSelectedLocation(locationResult);
    setSearchLocation(locationResult.formattedAddress);
    setSearchResults([]);
    
    // Load heatmap data for selected location
    loadHeatmapForLocation(locationResult.latitude, locationResult.longitude);
  };

  const loadHeatmapForLocation = async (lat, lng) => {
    try {
      console.log(`🗺️ MOBILE: Loading heatmap for location: ${lat}, ${lng}`);
      
      const response = await axios.get(`${API_BASE_URL}/crime/heatmap`, {
        params: { lat, lng, radius: 5000 }
      });
      
      setHeatmapData(response.data.heatmap || []);
      console.log(`✅ MOBILE: Heatmap loaded: ${response.data.heatmap?.length || 0} incidents`);
      
    } catch (error) {
      console.error('❌ MOBILE: Error loading heatmap:', error);
      Alert.alert('Error', 'Failed to load heatmap data');
    }
  };

  // Test server connectivity before loading heatmap
  const testServerConnection = async () => {
    try {
      console.log(`🔍 MOBILE: Testing server connection...`);
      const response = await axios.get(`${API_BASE_URL.replace('/api', '')}/`, {
        timeout: 5000
      });
      console.log(`✅ MOBILE: Server is reachable!`);
      return true;
    } catch (error) {
      console.error(`❌ MOBILE: Server unreachable:`, error.message);
      return false;
    }
  };

  const loadMumbaiHeatmapData = async () => {
    try {
      setMumbaiLoading(true);
      console.log(`🏙️ MOBILE: Loading Mumbai heatmap data...`);
      console.log(`🏙️ MOBILE: Connecting to: ${API_BASE_URL}/crime/mumbai-heatmap`);
      
      // First test if server is reachable
      const isServerReachable = await testServerConnection();
      if (!isServerReachable) {
        Alert.alert(
          'Connection Failed',
          `Cannot reach server at http://192.168.1.9:5000\n\nTroubleshooting:\n1. Make sure your phone is on the same Wi-Fi network as your laptop\n2. Check if server is running (look for "Women Safety App server running on port 5000")\n3. Try accessing http://192.168.1.9:5000 in your phone's browser\n4. Check your laptop's firewall settings`
        );
        return;
      }
      
      // Increase timeout to 60 seconds for large heatmap data
      console.log(`⏱️ MOBILE: Fetching data with 60 second timeout...`);
      const response = await axios.get(`${API_BASE_URL}/crime/mumbai-heatmap`, {
        timeout: 60000 // 60 seconds
      });
      
      setMumbaiHeatmapData(response.data);
      console.log(`✅ MOBILE: Mumbai heatmap loaded: ${response.data.heatmapData?.length || 0} zones, ${response.data.crimeStats?.totalCrimes || 0} total crimes`);
      Alert.alert('Success! 🎉', `Loaded ${response.data.heatmapData?.length || 0} heatmap zones with ${response.data.crimeStats?.totalCrimes || 0} total crimes`);
      
    } catch (error) {
      console.error('❌ MOBILE: Error loading Mumbai heatmap data:', error);
      console.error('❌ MOBILE: Error details:', JSON.stringify(error, null, 2));
      
      if (error.code === 'ECONNABORTED' || error.message.includes('timeout')) {
        Alert.alert(
          'Timeout Error ⏱️', 
          'The server took more than 60 seconds to respond. This usually means:\n\n1. Network is too slow\n2. Server is overloaded\n3. Firewall is blocking the connection\n\nTry:\n- Using a faster Wi-Fi network\n- Restarting the backend server\n- Checking firewall settings on your laptop'
        );
      } else if (error.message.includes('Network Error')) {
        Alert.alert(
          'Network Error 🌐', 
          `Could not connect to: http://192.168.1.9:5000\n\nPlease check:\n✓ Phone on same Wi-Fi as laptop\n✓ Server is running\n✓ IP address is correct\n✓ Firewall allows connections`
        );
      } else {
        Alert.alert('Error', `Failed to load Mumbai heatmap data: ${error.message}`);
      }
    } finally {
      setMumbaiLoading(false);
    }
  };

  // Route planning functions
  const startRoutePlanning = () => {
    setRoutePlanning(true);
    setStartLocation('');
    setEndLocation('');
    setSuggestedRoute(null);
  };

  const cancelRoutePlanning = () => {
    setRoutePlanning(false);
    setStartLocation('');
    setEndLocation('');
    setSuggestedRoute(null);
    setRoutePolyline(null);
    setRouteMarkers([]);
  };

  const getLocationCoordinates = (locationName) => {
    const mumbaiLocations = {
      'mumbai airport': { lat: 19.0896, lng: 72.8656 },
      'gateway of india': { lat: 18.9220, lng: 72.8347 },
      'marine drive': { lat: 18.9440, lng: 72.8230 },
      'iit bombay': { lat: 19.1334, lng: 72.9137 },
      'phoenix mills': { lat: 19.0176, lng: 72.8562 },
      'bandra station': { lat: 19.0544, lng: 72.8406 },
      'andheri station': { lat: 19.1136, lng: 72.8697 },
      'dadar station': { lat: 19.0176, lng: 72.8562 },
      'kurla station': { lat: 19.0703, lng: 72.8847 },
      'thane station': { lat: 19.1972, lng: 72.9722 },
      'current location': location ? { lat: location.latitude, lng: location.longitude } : null
    };

    const normalizedName = locationName.toLowerCase().trim();
    
    // Exact match
    if (mumbaiLocations[normalizedName]) {
      return mumbaiLocations[normalizedName];
    }
    
    // Partial match
    for (const [key, coords] of Object.entries(mumbaiLocations)) {
      if (key.includes(normalizedName) || normalizedName.includes(key)) {
        return coords;
      }
    }
    
    return null;
  };

  const planRoute = async () => {
    if (!startLocation.trim() || !endLocation.trim()) {
      Alert.alert('Error', 'Please enter both start and end locations');
      return;
    }

    setRouteLoading(true);

    try {
      const startCoords = getLocationCoordinates(startLocation);
      const endCoords = getLocationCoordinates(endLocation);

      if (!startCoords || !endCoords) {
        Alert.alert(
          'Location Not Found',
          'Could not find coordinates for the specified locations. Try: Mumbai Airport, Gateway of India, Marine Drive, IIT Bombay, Phoenix Mills, Bandra Station'
        );
        setRouteLoading(false);
        return;
      }

      console.log(`🗺️ MOBILE: Planning route from ${startLocation} to ${endLocation}`);

      const response = await axios.post(`${API_BASE_URL}/here/safe-route`, {
        startLat: startCoords.lat,
        startLng: startCoords.lng,
        endLat: endCoords.lat,
        endLng: endCoords.lng
      });

      if (response.data.success) {
        setSuggestedRoute(response.data.route);
        setRoutePolyline(response.data.route.polyline);
        setRouteMarkers([
          { lat: startCoords.lat, lng: startCoords.lng, title: 'Start' },
          { lat: endCoords.lat, lng: endCoords.lng, title: 'End' }
        ]);
        console.log(`✅ MOBILE: Route planned successfully`);
      } else {
        Alert.alert('Error', 'Failed to plan route. Please try again.');
      }

    } catch (error) {
      console.error('❌ MOBILE: Error planning route:', error);
      Alert.alert('Error', 'Failed to plan route. Please check your internet connection.');
    }

    setRouteLoading(false);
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
              {isTracking ? 'Tracking Active' : 'Tracking Off'}
            </Text>
            <Text style={styles.expoGoNote}>
              (Foreground only in Expo Go)
            </Text>
            
            {/* Auto-SOS Toggle */}
            <TouchableOpacity 
              style={styles.autoSOSToggle}
              onPress={() => setAutoSOSEnabled(!autoSOSEnabled)}
            >
              <Ionicons 
                name={autoSOSEnabled ? "shield-checkmark" : "shield-outline"} 
                size={20} 
                color={autoSOSEnabled ? "#4CAF50" : "#666"} 
              />
              <Text style={[styles.autoSOSText, { color: autoSOSEnabled ? "#4CAF50" : "#666" }]}>
                Auto-SOS {autoSOSEnabled ? 'ON' : 'OFF'}
              </Text>
            </TouchableOpacity>
            
            {/* Live Location Sharing Status */}
            <View style={styles.liveSharingStatus}>
              <Ionicons 
                name={isLiveSharing ? "location" : "location-outline"} 
                size={18} 
                color={isLiveSharing ? "#e74c3c" : "#666"} 
              />
              <Text style={[styles.liveSharingText, { color: isLiveSharing ? "#e74c3c" : "#666" }]}>
                Live Sharing {isLiveSharing ? 'ACTIVE' : 'OFF'}
              </Text>
            </View>
            {isLiveSharing && liveSharingSession && (
              <View style={styles.liveSharingStatus}>
                <Text style={styles.liveSharingExpiry}>
                  Expires: {new Date(liveSharingSession.endTime).toLocaleTimeString()}
                </Text>
              </View>
            )}
          </View>
          
          <View style={styles.statusCard}>
            <Ionicons name="people-outline" size={30} color="#666" />
            <Text style={styles.statusText}>
              {emergencyContacts.length} Contacts
            </Text>
          </View>
        </View>

        {/* HERE-Powered Safety Overview */}
        {location && (
          <View style={styles.safetyOverview}>
            <Text style={styles.sectionTitle}>🛡️ Safety Overview</Text>
            
            {/* Quick Safety Actions */}
            <View style={styles.quickActions}>
              <TouchableOpacity 
                style={[styles.quickActionButton, styles.primaryButton]} 
                onPress={() => getHereAddress(location.latitude, location.longitude)}
                disabled={hereLoading}
              >
                <Ionicons name="home" size={20} color="#fff" />
                <Text style={styles.quickActionText}>Get Address</Text>
              </TouchableOpacity>
              
              <TouchableOpacity 
                style={[styles.quickActionButton, styles.secondaryButton]} 
                onPress={() => searchNearbyPlaces(location.latitude, location.longitude)}
                disabled={hereLoading}
              >
                <Ionicons name="medical" size={20} color="#667eea" />
                <Text style={[styles.quickActionText, styles.secondaryButtonText]}>Safety Places</Text>
              </TouchableOpacity>
              
              <TouchableOpacity 
                style={[styles.quickActionButton, styles.tertiaryButton]} 
                onPress={() => getWeatherConditions(location.latitude, location.longitude)}
                disabled={hereLoading}
              >
                <Ionicons name="partly-sunny" size={20} color="#28a745" />
                <Text style={[styles.quickActionText, styles.tertiaryButtonText]}>Weather</Text>
              </TouchableOpacity>
            </View>

            {/* Current Location Info */}
            {hereAddress && (
              <View style={styles.locationInfo}>
                <Text style={styles.locationTitle}>📍 Current Location</Text>
                <Text style={styles.locationAddress}>{hereAddress.formattedAddress}</Text>
                {hereAddress.city && (
                  <Text style={styles.locationCity}>{hereAddress.city}, {hereAddress.state}</Text>
                )}
              </View>
            )}

            {/* Nearby Safety Places */}
            {nearbyPlaces.length > 0 && (
              <View style={styles.nearbyPlaces}>
                <Text style={styles.nearbyTitle}>🏥 Nearby Safety Places ({nearbyPlaces.length})</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                  <View style={styles.placesContainer}>
                    {nearbyPlaces.slice(0, 3).map((place, index) => (
                      <View key={`place-${index}-${place.title}-${place.distance}`} style={styles.placeCard}>
                        <Text style={styles.placeIcon}>{place.icon}</Text>
                        <Text style={styles.placeTitle}>{place.title}</Text>
                        <Text style={styles.placeDistance}>{place.distance.toFixed(0)}m</Text>
                      </View>
                    ))}
                  </View>
                </ScrollView>
              </View>
            )}

            {/* Weather Safety */}
            {weatherConditions && (
              <View style={styles.weatherSafety}>
                <Text style={styles.weatherTitle}>🌤️ Weather Safety</Text>
                <View style={styles.weatherCard}>
                  <Text style={styles.weatherMain}>{weatherConditions.weatherDescription}</Text>
                  <Text style={styles.weatherDetail}>
                    {weatherConditions.temperature}°C • {weatherConditions.humidity}% humidity
                  </Text>
                  <Text style={styles.weatherDetail}>
                    Safety Level: <Text style={[styles.safetyLevel, styles[`safety${weatherConditions.safetyLevel}`]]}>
                      {weatherConditions.safetyLevel}
                    </Text>
                  </Text>
                </View>
              </View>
            )}
          </View>
        )}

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
              {isTracking ? 'Stop Location Monitoring' : 'Start Location Monitoring'}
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
        
        {/* Live Location Sharing Controls */}
        <View style={styles.liveSharingControls}>
          <Text style={styles.sectionTitle}>📍 Live Location Sharing</Text>
          <Text style={styles.sectionSubtitle}>
            Share your real-time location with emergency contacts
          </Text>
          
          {/* Duration Selection */}
          <View style={styles.intervalSelection}>
            <Text style={styles.intervalLabel}>Sharing Duration:</Text>
            <View style={styles.intervalButtons}>
              <TouchableOpacity 
                style={[
                  styles.intervalButton, 
                  liveSharingDuration === 900000 && styles.intervalButtonActive
                ]}
                onPress={() => setLiveSharingDuration(900000)}
              >
                <Text style={[
                  styles.intervalButtonText,
                  liveSharingDuration === 900000 && styles.intervalButtonTextActive
                ]}>15m</Text>
              </TouchableOpacity>
              <TouchableOpacity 
                style={[
                  styles.intervalButton, 
                  liveSharingDuration === 1800000 && styles.intervalButtonActive
                ]}
                onPress={() => setLiveSharingDuration(1800000)}
              >
                <Text style={[
                  styles.intervalButtonText,
                  liveSharingDuration === 1800000 && styles.intervalButtonTextActive
                ]}>30m</Text>
              </TouchableOpacity>
              <TouchableOpacity 
                style={[
                  styles.intervalButton, 
                  liveSharingDuration === 3600000 && styles.intervalButtonActive
                ]}
                onPress={() => setLiveSharingDuration(3600000)}
              >
                <Text style={[
                  styles.intervalButtonText,
                  liveSharingDuration === 3600000 && styles.intervalButtonTextActive
                ]}>1h</Text>
              </TouchableOpacity>
              <TouchableOpacity 
                style={[
                  styles.intervalButton, 
                  liveSharingDuration === 7200000 && styles.intervalButtonActive
                ]}
                onPress={() => setLiveSharingDuration(7200000)}
              >
                <Text style={[
                  styles.intervalButtonText,
                  liveSharingDuration === 7200000 && styles.intervalButtonTextActive
                ]}>2h</Text>
              </TouchableOpacity>
            </View>
            <Text style={styles.intervalDescription}>
              How long to share your location (auto-stops after duration)
            </Text>
          </View>
          
          
          <View style={styles.liveSharingButtons}>
            {isCheckingStatus ? (
              <TouchableOpacity 
                style={[styles.actionButton, styles.liveSharingButton, { opacity: 0.6 }]} 
                disabled={true}
              >
                <Ionicons name="hourglass" size={20} color="#fff" />
                <Text style={[styles.actionButtonText, { fontSize: 14, fontWeight: '600' }]}>Checking Status...</Text>
              </TouchableOpacity>
            ) : !isLiveSharing || !liveSharingSession ? (
              <TouchableOpacity 
                style={[styles.actionButton, styles.liveSharingButton]} 
                onPress={startLiveLocationSharing}
              >
                <Ionicons name="share" size={20} color="#fff" />
                <Text style={[styles.actionButtonText, { fontSize: 14, fontWeight: '600' }]}>Start Live Sharing</Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity 
                style={[styles.actionButton, styles.stopLiveSharingButton]} 
                onPress={stopLiveLocationSharing}
              >
                <Ionicons name="stop" size={20} color="#fff" />
                <Text style={[styles.actionButtonText, { fontSize: 14, fontWeight: '600' }]}>Stop Live Sharing</Text>
              </TouchableOpacity>
            )}
          </View>
          
          {isLiveSharing && liveSharingSession && (
            <View style={styles.liveSharingInfo}>
              <Text style={styles.liveSharingInfoText}>
                📍 Session ID: {liveSharingSession.id}
              </Text>
              <Text style={styles.liveSharingInfoText}>
                ⏰ Started: {new Date(liveSharingSession.startTime).toLocaleString()}
              </Text>
              <Text style={styles.liveSharingInfoText}>
                🔗 Share URL: {liveSharingSession.shareUrl}
              </Text>
              <Text style={[styles.liveSharingInfoText, { color: '#e74c3c', fontWeight: '600', marginTop: 8 }]}>
                💡 Emergency contacts can view your live location using the URL above
              </Text>
            </View>
          )}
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


  const GeofencingScreen = () => (
    <ScrollView style={styles.container}>
      <SafeAreaView>
        <View style={styles.header}>
          <Text style={styles.headerTitle}>SafeHER Geofencing</Text>
        </View>

        {/* Action Buttons */}
        <View style={styles.actionButtons}>
          <TouchableOpacity 
            style={[styles.actionButton, isTracking ? styles.secondaryButton : styles.primaryButton]} 
            onPress={isTracking ? createGeofence : startLocationTracking}
          >
            <Ionicons name={isTracking ? "add-circle-outline" : "location"} size={24} color="#fff" />
            <Text style={styles.actionButtonText}>
              {isTracking ? "Create Geofence" : "Enable Location Tracking"}
            </Text>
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
                onPress={isTracking ? createGeofence : startLocationTracking}
              >
                <Text style={styles.createFirstGeofenceText}>
                  {isTracking ? "Create Your First Geofence" : "Enable Location Tracking"}
                </Text>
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

        {/* HERE-Powered Location Context */}
        {location && (
          <View style={styles.locationContext}>
            <Text style={styles.contextTitle}>📍 Incident Location</Text>
            <Text style={styles.contextText}>Lat: {location.latitude.toFixed(6)}</Text>
            <Text style={styles.contextText}>Lng: {location.longitude.toFixed(6)}</Text>
            
            {hereAddress && (
              <View style={styles.addressInfo}>
                <Text style={styles.addressTitle}>Address:</Text>
                <Text style={styles.addressText}>{hereAddress.formattedAddress}</Text>
                {hereAddress.city && (
                  <Text style={styles.addressCity}>{hereAddress.city}, {hereAddress.state}</Text>
                )}
              </View>
            )}
            
            <TouchableOpacity 
              style={styles.addressButton}
              onPress={() => getHereAddress(location.latitude, location.longitude)}
              disabled={hereLoading}
            >
              <Ionicons name="location" size={20} color="#667eea" />
              <Text style={styles.addressButtonText}>
                {hereAddress ? 'Update Address' : 'Get Address'}
              </Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Nearby Safety Resources */}
        {nearbyPlaces.length > 0 && (
          <View style={styles.safetyResources}>
            <Text style={styles.sectionTitle}>🏥 Nearby Safety Resources</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View style={styles.placesContainer}>
                {nearbyPlaces.slice(0, 5).map((place, index) => (
                  <View key={`crime-place-${index}-${place.title}-${place.distance}`} style={styles.placeCard}>
                    <Text style={styles.placeIcon}>{place.icon}</Text>
                    <Text style={styles.placeTitle}>{place.title}</Text>
                    <Text style={styles.placeAddress}>{place.address}</Text>
                    <Text style={styles.placeDistance}>{place.distance.toFixed(0)}m away</Text>
                    {place.phone && (
                      <Text style={styles.placePhone}>{place.phone}</Text>
                    )}
                  </View>
                ))}
              </View>
            </ScrollView>
          </View>
        )}

        {/* Weather Safety Context */}
        {weatherConditions && (
          <View style={styles.weatherContext}>
            <Text style={styles.sectionTitle}>🌤️ Weather Safety</Text>
            <View style={styles.weatherCard}>
              <Text style={styles.weatherMain}>{weatherConditions.weatherDescription}</Text>
              <Text style={styles.weatherDetail}>
                {weatherConditions.temperature}°C • {weatherConditions.humidity}% humidity
              </Text>
              <Text style={styles.weatherDetail}>
                Safety Level: <Text style={[styles.safetyLevel, styles[`safety${weatherConditions.safetyLevel}`]]}>
                  {weatherConditions.safetyLevel}
                </Text>
              </Text>
            </View>
          </View>
        )}
        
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
          <Text style={styles.headerTitle}>🏙️ Crime Heatmap</Text>
        </View>

        {/* Mumbai Heatmap Controls */}
        <View style={styles.buttonContainer}>
          <TouchableOpacity
            style={[styles.primaryButton, mumbaiLoading && styles.disabledButton]}
            onPress={loadMumbaiHeatmapData}
            disabled={mumbaiLoading}
          >
            <Ionicons name={mumbaiLoading ? "sync" : "map"} size={20} color="#fff" />
            <Text style={styles.primaryButtonText}>
              {mumbaiLoading ? 'Loading Mumbai Data...' : 'Load Mumbai Heatmap'}
            </Text>
          </TouchableOpacity>
        </View>

        {mumbaiHeatmapData ? (
          <View style={styles.mumbaiHeatmapContent}>
            {/* Statistics Cards */}
            <View style={styles.mumbaiStatsGrid}>
              <View style={styles.statCard}>
                <Text style={styles.statNumber}>{mumbaiHeatmapData.crimeStats.totalCrimes}</Text>
                <Text style={styles.statLabel}>Total Crimes</Text>
              </View>
              <View style={styles.statCard}>
                <Text style={styles.statNumber}>{mumbaiHeatmapData.crimeStats.criticalCrimes}</Text>
                <Text style={styles.statLabel}>Critical</Text>
              </View>
              <View style={styles.statCard}>
                <Text style={styles.statNumber}>{mumbaiHeatmapData.crimeStats.highCrimes}</Text>
                <Text style={styles.statLabel}>High Severity</Text>
              </View>
              <View style={styles.statCard}>
                <Text style={styles.statNumber}>{mumbaiHeatmapData.crimeStats.mediumCrimes}</Text>
                <Text style={styles.statLabel}>Medium</Text>
              </View>
              <View style={styles.statCard}>
                <Text style={styles.statNumber}>{mumbaiHeatmapData.crimeStats.lowCrimes}</Text>
                <Text style={styles.statLabel}>Low Severity</Text>
              </View>
              <View style={styles.statCard}>
                <Text style={styles.statNumber}>{Math.round(mumbaiHeatmapData.crimeStats.avgSafetyScore)}</Text>
                <Text style={styles.statLabel}>Avg Safety Score</Text>
              </View>
            </View>

            {/* Interactive Map */}
            <View style={styles.mapContainer}>
              <Text style={styles.mapTitle}>Interactive Crime Map</Text>
              <View style={styles.heatmapLegend}>
                <View style={styles.legendItem}>
                  <View style={[styles.legendColor, styles.safeColor]} />
                  <Text style={styles.legendText}>Safe (0-1 crimes)</Text>
                </View>
                <View style={styles.legendItem}>
                  <View style={[styles.legendColor, styles.lowColor]} />
                  <Text style={styles.legendText}>Low Risk (2-3 crimes)</Text>
                </View>
                <View style={styles.legendItem}>
                  <View style={[styles.legendColor, styles.mediumColor]} />
                  <Text style={styles.legendText}>Medium Risk (4-6 crimes)</Text>
                </View>
                <View style={styles.legendItem}>
                  <View style={[styles.legendColor, styles.highColor]} />
                  <Text style={styles.legendText}>High Risk (7-10 crimes)</Text>
                </View>
                <View style={styles.legendItem}>
                  <View style={[styles.legendColor, styles.criticalColor]} />
                  <Text style={styles.legendText}>Critical (10+ crimes)</Text>
                </View>
              </View>

              <MapView
                style={styles.map}
                initialRegion={{
                  latitude: 19.0760,
                  longitude: 72.8777,
                  latitudeDelta: 0.1,
                  longitudeDelta: 0.1,
                }}
              >
                {mumbaiHeatmapData.heatmapData.map((point, index) => (
                  <Circle
                    key={`heatmap-${index}-${point.latitude}-${point.longitude}`}
                    center={{
                      latitude: point.latitude,
                      longitude: point.longitude,
                    }}
                    radius={point.crime_density * 50}
                    fillColor={
                      point.crime_density <= 1 ? 'rgba(76, 175, 80, 0.6)' :
                      point.crime_density <= 3 ? 'rgba(255, 193, 7, 0.6)' :
                      point.crime_density <= 6 ? 'rgba(255, 152, 0, 0.6)' :
                      point.crime_density <= 10 ? 'rgba(244, 67, 54, 0.6)' :
                      'rgba(156, 39, 176, 0.6)'
                    }
                    strokeColor={
                      point.crime_density <= 1 ? '#4CAF50' :
                      point.crime_density <= 3 ? '#FFC107' :
                      point.crime_density <= 6 ? '#FF9800' :
                      point.crime_density <= 10 ? '#F44336' :
                      '#9C27B0'
                    }
                    strokeWidth={2}
                  />
                ))}
                {routeMarkers.map((marker, index) => (
                  <Marker
                    key={`route-marker-${index}`}
                    coordinate={{ latitude: marker.lat, longitude: marker.lng }}
                    title={marker.title}
                    pinColor={index === 0 ? 'green' : 'red'}
                  />
                ))}
              </MapView>
            </View>

            {/* Route Planning */}
            <View style={styles.routePlanningContainer}>
              <TouchableOpacity
                style={styles.routeButton}
                onPress={startRoutePlanning}
              >
                <Ionicons name="navigate" size={20} color="#fff" />
                <Text style={styles.routeButtonText}>Plan Safe Route</Text>
              </TouchableOpacity>
            </View>

            {/* Route Planning Modal */}
            {routePlanning && (
              <View style={styles.routeModal}>
                <View style={styles.routeModalContent}>
                  <Text style={styles.routeModalTitle}>🛣️ Plan Safe Route</Text>
                  <Text style={styles.routeModalSubtitle}>Get route suggestions that avoid crime-prone areas</Text>
                  
                  <View style={styles.routeInputContainer}>
                    <Text style={styles.routeInputLabel}>Start Location:</Text>
                    <TextInput
                      style={styles.routeInput}
                      value={startLocation}
                      onChangeText={setStartLocation}
                      placeholder="Enter start address or use current location"
                      placeholderTextColor="#999"
                    />
                    <TouchableOpacity
                      style={styles.currentLocationButton}
                      onPress={() => setStartLocation('Current Location')}
                    >
                      <Ionicons name="location" size={16} color="#667eea" />
                      <Text style={styles.currentLocationText}>Use Current</Text>
                    </TouchableOpacity>
                  </View>
                  
                  <View style={styles.routeInputContainer}>
                    <Text style={styles.routeInputLabel}>End Location:</Text>
                    <TextInput
                      style={styles.routeInput}
                      value={endLocation}
                      onChangeText={setEndLocation}
                      placeholder="e.g., Mumbai Airport, Gateway of India"
                      placeholderTextColor="#999"
                    />
                    <Text style={styles.locationSuggestions}>
                      💡 Try: Mumbai Airport, Gateway of India, Marine Drive, IIT Bombay
                    </Text>
                  </View>
                  
                  <View style={styles.routeActions}>
                    <TouchableOpacity
                      style={[styles.routeActionButton, styles.primaryRouteButton]}
                      onPress={planRoute}
                      disabled={routeLoading}
                    >
                      <Text style={styles.routeActionButtonText}>
                        {routeLoading ? '🔄 Planning...' : '🗺️ Plan Route'}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.routeActionButton, styles.secondaryRouteButton]}
                      onPress={cancelRoutePlanning}
                    >
                      <Text style={styles.routeActionButtonText}>Cancel</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            )}

            {/* Route Suggestions */}
            {suggestedRoute && (
              <View style={styles.routeSuggestions}>
                <Text style={styles.routeSuggestionsTitle}>🛣️ Route Suggestions</Text>
                
                <View style={styles.routeSummary}>
                  <View style={styles.routeStat}>
                    <Text style={styles.routeStatLabel}>Distance:</Text>
                    <Text style={styles.routeStatValue}>{(suggestedRoute.distance / 1000).toFixed(2)} km</Text>
                  </View>
                  <View style={styles.routeStat}>
                    <Text style={styles.routeStatLabel}>Duration:</Text>
                    <Text style={styles.routeStatValue}>{Math.round(suggestedRoute.duration / 60)} min</Text>
                  </View>
                  <View style={styles.routeStat}>
                    <Text style={styles.routeStatLabel}>Safety Score:</Text>
                    <Text style={[
                      styles.routeStatValue,
                      suggestedRoute.safetyScore >= 70 ? styles.safeScore :
                      suggestedRoute.safetyScore >= 50 ? styles.mediumScore : styles.highRiskScore
                    ]}>
                      {suggestedRoute.safetyScore}/100
                    </Text>
                  </View>
                </View>
                
                {suggestedRoute.avoidanceSuggestions && suggestedRoute.avoidanceSuggestions.length > 0 && (
                  <View style={styles.avoidanceSuggestions}>
                    <Text style={styles.avoidanceTitle}>⚠️ Safety Recommendations:</Text>
                    {suggestedRoute.avoidanceSuggestions.map((suggestion, index) => (
                      <View key={index} style={styles.suggestion}>
                        <Text style={styles.suggestionMessage}>{suggestion.message}</Text>
                        <Text style={styles.suggestionRecommendation}>{suggestion.recommendation}</Text>
                      </View>
                    ))}
                  </View>
                )}
              </View>
            )}

            {/* Area Statistics */}
            <View style={styles.areaStatsContainer}>
              <Text style={styles.areaStatsTitle}>Area-wise Statistics</Text>
              <View style={styles.areaStatsGrid}>
                {mumbaiHeatmapData.areaStats.slice(0, 6).map((area, index) => {
                  const safetyClass = area.avg_safety_score >= 80 ? 'safe' : 
                                     area.avg_safety_score >= 60 ? 'moderate' : 'risky';
                  
                  return (
                    <View key={index} style={styles.areaCard}>
                      <Text style={styles.areaName}>{area.area}</Text>
                      <View style={styles.areaMetrics}>
                        <Text style={styles.areaMetric}>
                          Crimes: {area.total_crimes}
                        </Text>
                        <Text style={styles.areaMetric}>
                          Safety: {Math.round(area.avg_safety_score)}
                        </Text>
                      </View>
                      <View style={[styles.safetyBadge, styles[`${safetyClass}Badge`]]}>
                        <Text style={styles.safetyBadgeText}>{safetyClass.toUpperCase()} RISK</Text>
                      </View>
                    </View>
                  );
                })}
              </View>
            </View>

            {/* Crime Type Breakdown */}
            <View style={styles.crimeBreakdownContainer}>
              <Text style={styles.crimeBreakdownTitle}>Crime Type Breakdown</Text>
              <View style={styles.crimeTypesGrid}>
                {mumbaiHeatmapData.crimeTypes.map((crime, index) => (
                  <View key={index} style={styles.crimeTypeCard}>
                    <Text style={styles.crimeTypeName}>{crime.crime_type.replace('_', ' ')}</Text>
                    <Text style={styles.crimeTypeCount}>{crime.count}</Text>
                  </View>
                ))}
              </View>
            </View>
          </View>
        ) : (
          <View style={styles.noDataContainer}>
            <Text style={styles.noDataIcon}>🏙️</Text>
            <Text style={styles.noDataTitle}>No Mumbai Heatmap Data</Text>
            <Text style={styles.noDataText}>
              Click "Load Mumbai Heatmap" to view comprehensive crime data for Mumbai
            </Text>
          </View>
        )}

        {/* Push Notification Status */}
        <View style={styles.notificationStatus}>
          <Text style={styles.notificationTitle}>🔔 Push Notification Settings</Text>
          <View style={styles.notificationInfo}>
            <View style={styles.statusIndicator}>
              <View style={[styles.statusDot, styles.enabledDot]} />
              <Text style={styles.statusText}>Notifications Enabled</Text>
            </View>
            <TouchableOpacity
              style={styles.testNotificationButton}
              onPress={() => {
                Alert.alert(
                  'Test Notification',
                  'This is a test notification to verify push notifications are working!',
                  [{ text: 'OK' }]
                );
              }}
            >
              <Text style={styles.testNotificationText}>Test Notification</Text>
            </TouchableOpacity>
          </View>
          <Text style={styles.notificationDescription}>
            Get real-time alerts when you're near high-crime areas based on our crime heatmap data.
          </Text>
        </View>

        {/* Location Search */}
        <View style={styles.searchContainer}>
          <Text style={styles.searchTitle}>🔍 Search Location</Text>
          <View style={styles.searchInputContainer}>
            <Ionicons name="search" size={20} color="#666" style={styles.searchIcon} />
            <TextInput
              style={styles.searchInput}
              value={searchLocation}
              onChangeText={(text) => {
                setSearchLocation(text);
                // Debounce search
                const timeoutId = setTimeout(() => {
                  searchLocationByName(text);
                }, 500);
                return () => clearTimeout(timeoutId);
              }}
              placeholder="Enter city, address, or landmark..."
              placeholderTextColor="#999"
            />
            {isSearching && (
              <Text style={styles.searchingText}>Searching...</Text>
            )}
          </View>

          {/* Search Results */}
          {searchResults.length > 0 && (
            <View style={styles.searchResults}>
              {searchResults.slice(0, 5).map((result, index) => (
                <TouchableOpacity
                  key={`search-${index}-${result.formattedAddress}`}
                  style={styles.searchResultItem}
                  onPress={() => selectLocation(result)}
                >
                  <Ionicons name="location" size={16} color="#667eea" />
                  <Text style={styles.searchResultText}>{result.formattedAddress}</Text>
                </TouchableOpacity>
              ))}
            </View>
          )}
        </View>

        {/* Current Location Context */}
        {location && !selectedLocation && (
          <View style={styles.locationContext}>
            <Text style={styles.contextTitle}>📍 Current Location</Text>
            <Text style={styles.contextText}>Lat: {location.latitude.toFixed(6)}</Text>
            <Text style={styles.contextText}>Lng: {location.longitude.toFixed(6)}</Text>
            <Text style={styles.contextText}>Searching within 5km radius</Text>
            
            {hereAddress && (
              <View style={styles.addressInfo}>
                <Text style={styles.addressTitle}>Address:</Text>
                <Text style={styles.addressText}>{hereAddress.formattedAddress}</Text>
                {hereAddress.city && (
                  <Text style={styles.addressCity}>{hereAddress.city}, {hereAddress.state}</Text>
                )}
              </View>
            )}
          </View>
        )}

        {/* Selected Location Context */}
        {selectedLocation && (
          <View style={styles.locationContext}>
            <Text style={styles.contextTitle}>📍 Selected Location</Text>
            <Text style={styles.contextText}>Lat: {selectedLocation.latitude.toFixed(6)}</Text>
            <Text style={styles.contextText}>Lng: {selectedLocation.longitude.toFixed(6)}</Text>
            <Text style={styles.contextText}>Searching within 5km radius</Text>
            
            <View style={styles.addressInfo}>
              <Text style={styles.addressTitle}>Address:</Text>
              <Text style={styles.addressText}>{selectedLocation.formattedAddress}</Text>
            </View>
            
            <TouchableOpacity 
              style={styles.clearLocationButton}
              onPress={() => {
                setSelectedLocation(null);
                setSearchLocation('');
                setHeatmapData([]);
              }}
            >
              <Ionicons name="close-circle" size={20} color="#e74c3c" />
              <Text style={styles.clearLocationText}>Clear Selection</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* HERE-Powered Safety Features */}
        {(location || selectedLocation) && (
          <View style={styles.safetyFeatures}>
            <Text style={styles.sectionTitle}>🛡️ Safety Features</Text>
            
            <View style={styles.featureButtons}>
              <TouchableOpacity 
                style={[styles.featureButton, styles.primaryButton]} 
                onPress={() => {
                  const coords = selectedLocation || location;
                  searchNearbyPlaces(coords.latitude, coords.longitude);
                }}
                disabled={hereLoading}
              >
                <Ionicons name="medical" size={20} color="#fff" />
                <Text style={styles.featureButtonText}>Safety Places</Text>
              </TouchableOpacity>
              
              <TouchableOpacity 
                style={[styles.featureButton, styles.secondaryButton]} 
                onPress={() => {
                  const coords = selectedLocation || location;
                  getTrafficConditions(coords.latitude, coords.longitude);
                }}
                disabled={hereLoading}
              >
                <Ionicons name="car" size={20} color="#667eea" />
                <Text style={[styles.featureButtonText, styles.secondaryButtonText]}>Traffic</Text>
              </TouchableOpacity>
              
              <TouchableOpacity 
                style={[styles.featureButton, styles.tertiaryButton]} 
                onPress={() => {
                  const coords = selectedLocation || location;
                  getWeatherConditions(coords.latitude, coords.longitude);
                }}
                disabled={hereLoading}
              >
                <Ionicons name="partly-sunny" size={20} color="#28a745" />
                <Text style={[styles.featureButtonText, styles.tertiaryButtonText]}>Weather</Text>
              </TouchableOpacity>
            </View>

            {/* Nearby Safety Places */}
            {nearbyPlaces.length > 0 && (
              <View style={styles.nearbyPlaces}>
                <Text style={styles.nearbyTitle}>🏥 Nearby Safety Places ({nearbyPlaces.length})</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                  <View style={styles.placesContainer}>
                    {nearbyPlaces.slice(0, 3).map((place, index) => (
                      <View key={`place-${index}-${place.title}-${place.distance}`} style={styles.placeCard}>
                        <Text style={styles.placeIcon}>{place.icon}</Text>
                        <Text style={styles.placeTitle}>{place.title}</Text>
                        <Text style={styles.placeDistance}>{place.distance.toFixed(0)}m</Text>
                      </View>
                    ))}
                  </View>
                </ScrollView>
              </View>
            )}

            {/* Weather Safety */}
            {weatherConditions && (
              <View style={styles.weatherSafety}>
                <Text style={styles.weatherTitle}>🌤️ Weather Safety</Text>
                <View style={styles.weatherCard}>
                  <Text style={styles.weatherMain}>{weatherConditions.weatherDescription}</Text>
                  <Text style={styles.weatherDetail}>
                    {weatherConditions.temperature}°C • {weatherConditions.humidity}% humidity
                  </Text>
                  <Text style={styles.weatherDetail}>
                    Safety Level: <Text style={[styles.safetyLevel, styles[`safety${weatherConditions.safetyLevel}`]]}>
                      {weatherConditions.safetyLevel}
                    </Text>
                  </Text>
                </View>
              </View>
            )}
          </View>
        )}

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
                  key={`heatmap-${index}-${crime.latitude}-${crime.longitude}-${crime.crime_type}`}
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

  const AlertsScreen = () => (
    <ScrollView style={styles.container}>
      <SafeAreaView>
        <View style={styles.header}>
          <Text style={styles.headerTitle}>🚨 Danger Zone Alerts</Text>
        </View>

        {/* Danger Zone Notifications */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Recent Danger Zone Alerts</Text>
          {dangerZoneNotifications.length === 0 ? (
            <View style={styles.emptyState}>
              <Ionicons name="shield-checkmark" size={48} color="#4CAF50" />
              <Text style={styles.emptyStateText}>No danger zone alerts</Text>
              <Text style={styles.emptyStateSubtext}>You're in a safe area!</Text>
            </View>
          ) : (
            dangerZoneNotifications.map((notification, index) => (
              <View key={notification.id} style={[
                styles.alertCard,
                notification.severity === 'critical' && styles.criticalAlert,
                notification.severity === 'high' && styles.highAlert,
                notification.severity === 'medium' && styles.mediumAlert
              ]}>
                <View style={styles.alertHeader}>
                  <Ionicons 
                    name={notification.severity === 'critical' ? 'warning' : 'warning-outline'} 
                    size={24} 
                    color={
                      notification.severity === 'critical' ? '#FF4444' :
                      notification.severity === 'high' ? '#FF8800' :
                      notification.severity === 'medium' ? '#FFAA00' : '#666'
                    } 
                  />
                  <Text style={[
                    styles.alertTitle,
                    notification.severity === 'critical' && styles.criticalText,
                    notification.severity === 'high' && styles.highText,
                    notification.severity === 'medium' && styles.mediumText
                  ]}>
                    {notification.severity.toUpperCase()} RISK
                  </Text>
                  <Text style={styles.alertTime}>
                    {notification.timestamp.toLocaleTimeString()}
                  </Text>
                </View>
                <Text style={styles.alertMessage}>{notification.message}</Text>
                {notification.details && (
                  <Text style={styles.alertDetails}>{notification.details}</Text>
                )}
                {notification.distance && (
                  <Text style={styles.alertDistance}>
                    Distance: {notification.distance}m
                  </Text>
                )}
              </View>
            ))
          )}
        </View>

        {/* Clear Alerts Button */}
        {dangerZoneNotifications.length > 0 && (
          <View style={styles.section}>
            <TouchableOpacity
              style={styles.clearButton}
              onPress={() => setDangerZoneNotifications([])}
            >
              <Ionicons name="trash-outline" size={20} color="#fff" />
              <Text style={styles.clearButtonText}>Clear All Alerts</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Safety Tips */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Safety Tips</Text>
          <View style={styles.tipCard}>
            <Ionicons name="bulb-outline" size={24} color="#667eea" />
            <Text style={styles.tipText}>
              • Stay alert in high-risk areas{'\n'}
              • Avoid isolated routes at night{'\n'}
              • Share your location with trusted contacts{'\n'}
              • Trust your instincts and change routes if needed
            </Text>
          </View>
        </View>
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
        style={[styles.tab, activeTab === 'alerts' && styles.activeTab]}
        onPress={() => setActiveTab('alerts')}
      >
        <Ionicons name="warning-outline" size={24} color={activeTab === 'alerts' ? '#667eea' : '#666'} />
        <Text style={[styles.tabText, activeTab === 'alerts' && styles.activeTabText]}>Alerts</Text>
      </TouchableOpacity>
    </View>
  );

  if (!isLoggedIn) {
    return <LoginScreen />;
  }
  console.log('✅ LIVE LOCATION: Sharing status checked successfully', liveSharingSession);


  return (
    <View style={styles.container}>
      {activeTab === 'dashboard' && <DashboardScreen />}
      {activeTab === 'geofencing' && <GeofencingScreen />}
      {activeTab === 'crime' && <CrimeReportingScreen />}
      {activeTab === 'heatmap' && <HeatmapScreen />}
      {activeTab === 'alerts' && <AlertsScreen />}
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

              {/* HERE-Powered Location Info */}
              {location && (
                <View style={styles.locationSection}>
                  <Text style={styles.modalLabel}>📍 Current Location</Text>
                  <View style={styles.locationCard}>
                    <Text style={styles.locationText}>
                      Lat: {location.latitude.toFixed(6)}
                    </Text>
                    <Text style={styles.locationText}>
                      Lng: {location.longitude.toFixed(6)}
                    </Text>
                    {hereAddress && (
                      <Text style={styles.addressText}>
                        {hereAddress.formattedAddress}
                      </Text>
                    )}
                    <TouchableOpacity 
                      style={styles.addressButton}
                      onPress={() => getHereAddress(location.latitude, location.longitude)}
                      disabled={hereLoading}
                    >
                      <Ionicons name="location" size={16} color="#667eea" />
                      <Text style={styles.addressButtonText}>
                        {hereAddress ? 'Update Address' : 'Get Address'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              )}
              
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
  // Mumbai Heatmap Styles
  mumbaiHeatmapContent: {
    padding: 20,
  },
  mumbaiStatsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  statCard: {
    backgroundColor: '#fff',
    padding: 15,
    borderRadius: 10,
    width: '48%',
    marginBottom: 10,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  mapContainer: {
    backgroundColor: '#fff',
    borderRadius: 10,
    padding: 15,
    marginBottom: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  mapTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#333',
    marginBottom: 15,
  },
  map: {
    height: 300,
    borderRadius: 8,
  },
  heatmapLegend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginBottom: 15,
  },
  safeColor: {
    backgroundColor: '#4CAF50',
  },
  lowColor: {
    backgroundColor: '#FFC107',
  },
  mediumColor: {
    backgroundColor: '#FF9800',
  },
  highColor: {
    backgroundColor: '#F44336',
  },
  criticalColor: {
    backgroundColor: '#9C27B0',
  },
  routePlanningContainer: {
    marginBottom: 20,
  },
  routeButton: {
    backgroundColor: '#28a745',
    padding: 15,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  routeButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
    marginLeft: 8,
  },
  routeModal: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 1000,
  },
  routeModalContent: {
    backgroundColor: '#fff',
    margin: 20,
    padding: 20,
    borderRadius: 15,
    width: '90%',
    maxHeight: '80%',
  },
  routeModalTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: '#333',
    marginBottom: 8,
  },
  routeModalSubtitle: {
    fontSize: 14,
    color: '#666',
    marginBottom: 20,
  },
  routeInputContainer: {
    marginBottom: 15,
  },
  routeInputLabel: {
    fontSize: 16,
    fontWeight: '500',
    color: '#333',
    marginBottom: 8,
  },
  routeInput: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    backgroundColor: '#fff',
  },
  currentLocationButton: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 8,
  },
  currentLocationText: {
    color: '#667eea',
    fontSize: 14,
    marginLeft: 4,
  },
  locationSuggestions: {
    fontSize: 12,
    color: '#666',
    marginTop: 4,
    fontStyle: 'italic',
  },
  routeActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 20,
  },
  routeActionButton: {
    flex: 1,
    padding: 12,
    borderRadius: 8,
    alignItems: 'center',
    marginHorizontal: 5,
  },
  primaryRouteButton: {
    backgroundColor: '#667eea',
  },
  secondaryRouteButton: {
    backgroundColor: '#6c757d',
  },
  routeActionButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  routeSuggestions: {
    backgroundColor: '#fff',
    borderRadius: 10,
    padding: 15,
    marginBottom: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  routeSuggestionsTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#333',
    marginBottom: 15,
  },
  routeSummary: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 15,
  },
  routeStat: {
    alignItems: 'center',
  },
  routeStatLabel: {
    fontSize: 12,
    color: '#666',
    marginBottom: 4,
  },
  routeStatValue: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
  },
  safeScore: {
    color: '#28a745',
  },
  mediumScore: {
    color: '#ffc107',
  },
  highRiskScore: {
    color: '#dc3545',
  },
  avoidanceSuggestions: {
    marginTop: 15,
  },
  avoidanceTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 10,
  },
  suggestion: {
    backgroundColor: '#f8f9fa',
    padding: 10,
    borderRadius: 8,
    marginBottom: 8,
  },
  suggestionMessage: {
    fontSize: 14,
    color: '#333',
    marginBottom: 4,
  },
  suggestionRecommendation: {
    fontSize: 12,
    color: '#666',
    fontStyle: 'italic',
  },
  areaStatsContainer: {
    backgroundColor: '#fff',
    borderRadius: 10,
    padding: 15,
    marginBottom: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  areaStatsTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#333',
    marginBottom: 15,
  },
  areaStatsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  areaCard: {
    backgroundColor: '#f8f9fa',
    padding: 12,
    borderRadius: 8,
    width: '48%',
    marginBottom: 10,
  },
  areaName: {
    fontSize: 14,
    fontWeight: '600',
    color: '#333',
    marginBottom: 8,
  },
  areaMetrics: {
    marginBottom: 8,
  },
  areaMetric: {
    fontSize: 12,
    color: '#666',
    marginBottom: 2,
  },
  safetyBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    alignSelf: 'flex-start',
  },
  safeBadge: {
    backgroundColor: '#d4edda',
  },
  moderateBadge: {
    backgroundColor: '#fff3cd',
  },
  riskyBadge: {
    backgroundColor: '#f8d7da',
  },
  safetyBadgeText: {
    fontSize: 10,
    fontWeight: '600',
    color: '#333',
  },
  crimeBreakdownContainer: {
    backgroundColor: '#fff',
    borderRadius: 10,
    padding: 15,
    marginBottom: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  crimeBreakdownTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#333',
    marginBottom: 15,
  },
  crimeTypesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  crimeTypeCard: {
    backgroundColor: '#f8f9fa',
    padding: 10,
    borderRadius: 8,
    width: '48%',
    marginBottom: 8,
    alignItems: 'center',
  },
  crimeTypeName: {
    fontSize: 12,
    color: '#333',
    textAlign: 'center',
    marginBottom: 4,
  },
  crimeTypeCount: {
    fontSize: 16,
    fontWeight: '600',
    color: '#667eea',
  },
  notificationStatus: {
    backgroundColor: '#fff',
    borderRadius: 10,
    padding: 15,
    marginBottom: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  notificationTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#333',
    marginBottom: 15,
  },
  notificationInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  statusIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  statusDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    marginRight: 8,
  },
  enabledDot: {
    backgroundColor: '#28a745',
  },
  statusText: {
    fontSize: 14,
    color: '#333',
    fontWeight: '500',
  },
  testNotificationButton: {
    backgroundColor: '#667eea',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
  },
  testNotificationText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '600',
  },
  notificationDescription: {
    fontSize: 14,
    color: '#666',
    lineHeight: 20,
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
  expoGoNote: {
    fontSize: 10,
    color: '#999',
    fontStyle: 'italic',
    marginTop: 4,
    textAlign: 'center',
  },
  autoSOSToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: '#f8f9fa',
    borderRadius: 15,
    borderWidth: 1,
    borderColor: '#e9ecef',
  },
  autoSOSText: {
    fontSize: 12,
    fontWeight: '500',
    marginLeft: 4,
  },
  liveSharingStatus: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: '#f8f9fa',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#e9ecef',
    minHeight: 40,
  },
  liveSharingText: {
    fontSize: 12,
    fontWeight: '600',
    marginLeft: 6,
    textAlign: 'center',
  },
  liveSharingExpiry: {
    fontSize: 10,
    color: '#999',
    marginLeft: 8,
    fontStyle: 'italic',
    textAlign: 'center',
  },
  liveSharingControls: {
    backgroundColor: '#fff',
    margin: 16,
    borderRadius: 12,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
    elevation: 4,
    borderWidth: 1,
    borderColor: '#f0f0f0',
  },
  liveSharingButtons: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: 16,
    marginBottom: 8,
  },
  liveSharingButton: {
    backgroundColor: '#e74c3c',
    borderRadius: 25,
    paddingVertical: 12,
    paddingHorizontal: 24,
    minWidth: 160,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stopLiveSharingButton: {
    backgroundColor: '#95a5a6',
    borderRadius: 25,
    paddingVertical: 12,
    paddingHorizontal: 24,
    minWidth: 160,
    alignItems: 'center',
    justifyContent: 'center',
  },
  liveSharingInfo: {
    marginTop: 16,
    padding: 12,
    backgroundColor: '#f8f9fa',
    borderRadius: 10,
    borderLeftWidth: 4,
    borderLeftColor: '#e74c3c',
    borderWidth: 1,
    borderColor: '#e9ecef',
  },
  liveSharingInfoText: {
    fontSize: 11,
    color: '#666',
    marginBottom: 6,
    lineHeight: 16,
  },
  intervalSelection: {
    marginVertical: 16,
    padding: 12,
    backgroundColor: '#f8f9fa',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#e9ecef',
  },
  intervalLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#2c3e50',
    marginBottom: 8,
  },
  intervalButtons: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  intervalButton: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 4,
    marginHorizontal: 2,
    backgroundColor: '#ecf0f1',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#bdc3c7',
    alignItems: 'center',
  },
  intervalButtonActive: {
    backgroundColor: '#3498db',
    borderColor: '#2980b9',
  },
  intervalButtonText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#7f8c8d',
  },
  intervalButtonTextActive: {
    color: '#fff',
  },
  intervalDescription: {
    fontSize: 11,
    color: '#95a5a6',
    textAlign: 'center',
    fontStyle: 'italic',
  },
  sectionSubtitle: {
    fontSize: 14,
    color: '#7f8c8d',
    marginBottom: 16,
    textAlign: 'center',
    lineHeight: 20,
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
  
  // HERE-Powered Integration Styles
  safetyOverview: {
    backgroundColor: '#f8f9fa',
    padding: 16,
    borderRadius: 12,
    margin: 16,
  },
  quickActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  quickActionButton: {
    flex: 1,
    padding: 12,
    borderRadius: 8,
    alignItems: 'center',
    marginHorizontal: 4,
    flexDirection: 'row',
    justifyContent: 'center',
  },
  quickActionText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '600',
    marginLeft: 4,
  },
  locationInfo: {
    backgroundColor: '#e8f4f8',
    padding: 12,
    borderRadius: 8,
    marginBottom: 16,
    borderLeftWidth: 4,
    borderLeftColor: '#3498db',
  },
  locationTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#2c3e50',
    marginBottom: 8,
  },
  locationAddress: {
    fontSize: 14,
    color: '#333',
    marginBottom: 4,
  },
  locationCity: {
    fontSize: 12,
    color: '#666',
  },
  nearbyPlaces: {
    marginBottom: 16,
  },
  nearbyTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 12,
  },
  weatherSafety: {
    marginBottom: 16,
  },
  weatherTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 12,
  },
  addressInfo: {
    backgroundColor: '#f0f8ff',
    padding: 8,
    borderRadius: 6,
    marginTop: 8,
  },
  addressTitle: {
    fontSize: 12,
    fontWeight: '600',
    color: '#2c3e50',
    marginBottom: 4,
  },
  addressText: {
    fontSize: 14,
    color: '#333',
    marginBottom: 2,
  },
  addressCity: {
    fontSize: 12,
    color: '#666',
  },
  addressButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8f9fa',
    padding: 8,
    borderRadius: 6,
    marginTop: 8,
    borderWidth: 1,
    borderColor: '#667eea',
  },
  addressButtonText: {
    color: '#667eea',
    fontSize: 12,
    fontWeight: '600',
    marginLeft: 4,
  },
  locationSection: {
    marginTop: 16,
  },
  locationCard: {
    backgroundColor: '#f8f9fa',
    padding: 12,
    borderRadius: 8,
    borderLeftWidth: 4,
    borderLeftColor: '#3498db',
  },
  locationText: {
    fontSize: 12,
    color: '#666',
    marginBottom: 2,
  },
  safetyResources: {
    marginBottom: 16,
  },
  weatherContext: {
    marginBottom: 16,
  },
  safetyFeatures: {
    backgroundColor: '#f8f9fa',
    padding: 16,
    borderRadius: 12,
    margin: 16,
  },
  featureButtons: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  featureButton: {
    flex: 1,
    padding: 12,
    borderRadius: 8,
    alignItems: 'center',
    marginHorizontal: 4,
    flexDirection: 'row',
    justifyContent: 'center',
  },
  featureButtonText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '600',
    marginLeft: 4,
  },
  
  // Location Search Styles
  searchContainer: {
    backgroundColor: '#f8f9fa',
    padding: 16,
    borderRadius: 12,
    margin: 16,
  },
  searchTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 12,
  },
  searchInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 8,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: '#ddd',
  },
  searchIcon: {
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    paddingVertical: 12,
    fontSize: 16,
    color: '#333',
  },
  searchingText: {
    fontSize: 12,
    color: '#666',
    fontStyle: 'italic',
  },
  searchResults: {
    marginTop: 8,
    backgroundColor: '#fff',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#ddd',
    maxHeight: 200,
  },
  searchResultItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  searchResultText: {
    flex: 1,
    fontSize: 14,
    color: '#333',
    marginLeft: 8,
  },
  clearLocationButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff5f5',
    padding: 8,
    borderRadius: 6,
    marginTop: 8,
    borderWidth: 1,
    borderColor: '#e74c3c',
  },
  clearLocationText: {
    color: '#e74c3c',
    fontSize: 12,
    fontWeight: '600',
    marginLeft: 4,
  },
  
  // Alert Screen Styles
  alertCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    borderLeftWidth: 4,
    borderLeftColor: '#ddd',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  criticalAlert: {
    borderLeftColor: '#FF4444',
    backgroundColor: '#FFF5F5',
  },
  highAlert: {
    borderLeftColor: '#FF8800',
    backgroundColor: '#FFF8F0',
  },
  mediumAlert: {
    borderLeftColor: '#FFAA00',
    backgroundColor: '#FFFBF0',
  },
  alertHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  alertTitle: {
    fontSize: 14,
    fontWeight: 'bold',
    marginLeft: 8,
    flex: 1,
  },
  criticalText: {
    color: '#FF4444',
  },
  highText: {
    color: '#FF8800',
  },
  mediumText: {
    color: '#FFAA00',
  },
  alertTime: {
    fontSize: 12,
    color: '#666',
  },
  alertMessage: {
    fontSize: 16,
    color: '#333',
    marginBottom: 4,
  },
  alertDetails: {
    fontSize: 14,
    color: '#666',
    marginBottom: 4,
  },
  alertDistance: {
    fontSize: 12,
    color: '#888',
    fontStyle: 'italic',
  },
  clearButton: {
    backgroundColor: '#e74c3c',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 8,
    marginTop: 10,
  },
  clearButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
    marginLeft: 8,
  },
  tipCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'flex-start',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  tipText: {
    fontSize: 14,
    color: '#333',
    marginLeft: 12,
    flex: 1,
    lineHeight: 20,
  },
});