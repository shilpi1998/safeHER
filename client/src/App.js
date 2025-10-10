import React, { useState, useEffect } from 'react';
import axios from 'axios';
import io from 'socket.io-client';
import './App.css';

const API_BASE_URL = 'http://localhost:5000/api';

// Login Screen Component
function LoginScreen({ onLogin }) {
  const [phone, setPhone] = useState('');
  const [name, setName] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!phone.trim()) {
      window.alert('Please enter your mobile number');
      return;
    }
    
    setIsLoading(true);
    await onLogin(phone.trim(), name.trim() || undefined);
    setIsLoading(false);
  };

  return (
    <div className="login-container">
      <div className="login-card">
        <div className="login-header">
          <h1>🛡️ SafeHER</h1>
          <p className="login-subtitle">Your Safety, Our Priority</p>
        </div>
        
        <form onSubmit={handleSubmit} className="login-form">
          <div className="form-group">
            <label htmlFor="phone">Mobile Number *</label>
            <input
              type="tel"
              id="phone"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+1234567890"
              required
              className="form-input"
            />
          </div>
          
          <div className="form-group">
            <label htmlFor="name">Your Name (Optional)</label>
            <input
              type="text"
              id="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Enter your name"
              className="form-input"
            />
          </div>
          
          <button 
            type="submit" 
            className="btn btn-primary login-btn"
            disabled={isLoading}
          >
            {isLoading ? 'Logging in...' : '📱 Login with Mobile'}
          </button>
        </form>
        
        <div className="login-features">
          <h3>Features:</h3>
          <ul>
            <li>📍 Real-time location sharing</li>
            <li>🚨 Emergency SOS alerts</li>
            <li>🗺️ Crime heatmap visualization</li>
            <li>🚧 Geofencing for safe zones</li>
            <li>📱 Mobile app synchronization</li>
          </ul>
        </div>
        
        <div className="demo-note">
          <p>💡 <strong>Demo Mode:</strong> Use any mobile number to login</p>
          <p>🔒 Your data is stored securely and locally</p>
        </div>
      </div>
    </div>
  );
}

function App() {
  const [user, setUser] = useState(null);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [currentLocation, setCurrentLocation] = useState(null);
  const [isTracking, setIsTracking] = useState(false);
  const [nearbyDangerZones, setNearbyDangerZones] = useState([]);
  const [emergencyAlerts, setEmergencyAlerts] = useState([]);
  const [geofences, setGeofences] = useState([]);
  const [crimeReports, setCrimeReports] = useState([]);
  const [heatmapData, setHeatmapData] = useState([]);
  const [activeTab, setActiveTab] = useState('dashboard');
  
  // HERE API States
  const [hereAddress, setHereAddress] = useState(null);
  const [nearbyPlaces, setNearbyPlaces] = useState([]);
  const [trafficConditions, setTrafficConditions] = useState([]);
  const [weatherConditions, setWeatherConditions] = useState(null);
  const [safeRoute, setSafeRoute] = useState(null);
  const [mapImage, setMapImage] = useState(null);
  const [hereLoading, setHereLoading] = useState(false);
  
  // Live Location Sharing States
  const [isLiveSharing, setIsLiveSharing] = useState(false);
  const [liveSharingSession, setLiveSharingSession] = useState(null);
  const [liveSharingDuration, setLiveSharingDuration] = useState(3600000); // 1 hour default (how long sharing lasts)
  
  // Emergency Contacts States
  const [emergencyContacts, setEmergencyContacts] = useState([]);
  const [showAddContactModal, setShowAddContactModal] = useState(false);
  const [newContact, setNewContact] = useState({
    name: '',
    phone: '',
    relationship: ''
  });

  useEffect(() => {
    // Initialize socket connection
    const newSocket = io('http://localhost:5000');

    newSocket.on('locationUpdate', (data) => {
      if (data.userId === user?.id) {
        setCurrentLocation(data.location);
        setNearbyDangerZones(data.nearbyDangerZones);
      }
    });

    newSocket.on('emergencyAlert', (alert) => {
      setEmergencyAlerts(prev => [alert, ...prev]);
    });

    return () => newSocket.close();
  }, [user]);

  useEffect(() => {
    // Check if user is logged in from localStorage
    const savedUser = localStorage.getItem('user');
    if (savedUser) {
      const userData = JSON.parse(savedUser);
      setUser(userData);
      setIsLoggedIn(true);
      
      // Check live sharing status and load emergency contacts after user is set
      setTimeout(() => {
        checkLiveSharingStatus();
        loadEmergencyContacts();
      }, 1000);
    }
  }, []);

  // Mobile Login Function
  const handleMobileLogin = async (phone, name) => {
    try {
      console.log(`📱 Attempting mobile login for phone: ${phone}`);
      
      const response = await axios.post(`${API_BASE_URL}/auth/mobile-login`, {
        phone: phone,
        name: name || undefined
      });
      
      const userData = response.data.user;
      setUser(userData);
      setIsLoggedIn(true);
      
      // Save user to localStorage
      localStorage.setItem('user', JSON.stringify(userData));
      
      // Check live sharing status and load emergency contacts after user is set
      setTimeout(() => {
        checkLiveSharingStatus();
        loadEmergencyContacts();
      }, 1000);
      
      window.alert(`Welcome ${userData.name}!`);
    } catch (error) {
      console.error('Mobile login error:', error);
      window.alert('Failed to login. Please try again.');
    }
  };

  const getCurrentLocation = () => {
    if (!navigator.geolocation) {
      window.alert('Geolocation is not supported by this browser.');
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { latitude, longitude } = position.coords;
        const location = { latitude, longitude, address: 'Current Location' };
        setCurrentLocation(location);
        
        if (user) {
          updateLocation(location);
        }
      },
      (error) => {
        console.error('Error getting location:', error);
        window.alert('Unable to get your location. Please enable location services.');
      }
    );
  };

  const updateLocation = async (location) => {
    try {
      const response = await axios.post(`${API_BASE_URL}/location/update`, {
        userId: user.id,
        latitude: location.latitude,
        longitude: location.longitude,
        address: location.address
      });

      setNearbyDangerZones(response.data.nearbyDangerZones);
      
      // Update live location sharing if active
      if (isLiveSharing) {
        updateLiveLocation(location);
      }
    } catch (error) {
      console.error('Error updating location:', error);
    }
  };

  const updateLiveLocation = async (location) => {
    console.log('📍 LIVE LOCATION: updateLiveLocation called');
    console.log('📍 LIVE LOCATION: isLiveSharing:', isLiveSharing);
    console.log('📍 LIVE LOCATION: liveSharingSession:', !!liveSharingSession);
    console.log('📍 LIVE LOCATION: session ID:', liveSharingSession?.id);
    console.log('📍 LIVE LOCATION: location:', location.latitude, location.longitude);
    
    if (!isLiveSharing || !liveSharingSession) {
      console.log('⚠️ LIVE LOCATION: Skipping update - isLiveSharing:', isLiveSharing, 'session:', !!liveSharingSession);
      return;
    }
    
    try {
      console.log('📍 LIVE LOCATION: Updating location for session', liveSharingSession.id);
      
      const response = await axios.post(`${API_BASE_URL}/live-location/update`, {
        userId: user.id,
        latitude: location.latitude,
        longitude: location.longitude,
        address: location.address || 'Current Location'
      });
      
      console.log('✅ LIVE LOCATION: Location updated successfully:', response.data);
    } catch (error) {
      console.error('❌ LIVE LOCATION: Error updating location:', error);
      console.error('❌ LIVE LOCATION: Error response:', error.response?.data);
    }
  };

  const startTracking = () => {
    setIsTracking(true);
    getCurrentLocation();
    
    // Update location every 30 seconds
    const interval = setInterval(() => {
      if (isTracking) {
        getCurrentLocation();
      }
    }, 30000);

    return () => clearInterval(interval);
  };

  const stopTracking = () => {
    setIsTracking(false);
  };

  const triggerSOS = async () => {
    if (!currentLocation) {
      window.alert('Please enable location services first.');
      return;
    }

    if (!window.confirm('Are you sure you want to trigger an SOS alert? This will notify emergency contacts.')) {
      return;
    }

    try {
      await axios.post(`${API_BASE_URL}/emergency/sos`, {
        userId: user.id,
        latitude: currentLocation.latitude,
        longitude: currentLocation.longitude,
        message: 'SOS Alert - Emergency assistance needed'
      });

      window.alert('SOS alert has been sent! Emergency contacts have been notified.');
    } catch (error) {
      console.error('Error triggering SOS:', error);
      window.alert('Failed to send SOS alert. Please try again.');
    }
  };

  const createGeofence = async () => {
    const name = window.prompt('Enter geofence name:');
    const type = window.prompt('Enter type (safe/unsafe):');
    const radius = window.prompt('Enter radius in meters:');

    if (!name || !type || !radius) return;

    try {
      await axios.post(`${API_BASE_URL}/geofence/create`, {
        userId: user.id,
        name,
        type,
        center: currentLocation,
        radius: parseInt(radius),
        description: `${type} zone`
      });

      window.alert('Geofence created successfully!');
      loadGeofences();
    } catch (error) {
      console.error('Error creating geofence:', error);
      window.alert('Failed to create geofence.');
    }
  };

  const reportCrime = async () => {
    const crimeType = window.prompt('Enter crime type (harassment/assault/stalking/theft/other):');
    const description = window.prompt('Enter description:');
    const severity = window.prompt('Enter severity (low/medium/high):');

    if (!crimeType || !description || !severity) return;

    try {
      await axios.post(`${API_BASE_URL}/crime/report`, {
        reporterId: user.id,
        latitude: currentLocation?.latitude || 0,
        longitude: currentLocation?.longitude || 0,
        crimeType,
        description,
        severity,
        isAnonymous: false
      });

      window.alert('Crime report submitted successfully!');
    } catch (error) {
      console.error('Error reporting crime:', error);
      window.alert('Failed to submit crime report.');
    }
  };

  const loadGeofences = async () => {
    try {
      const response = await axios.get(`${API_BASE_URL}/geofence/list/${user.id}`);
      setGeofences(response.data.geofences);
    } catch (error) {
      console.error('Error loading geofences:', error);
    }
  };

  const loadCrimeReports = async () => {
    try {
      const response = await axios.get(`${API_BASE_URL}/admin/crime-reports`);
      setCrimeReports(response.data.reports);
    } catch (error) {
      console.error('Error loading crime reports:', error);
    }
  };

  const loadHeatmapData = async () => {
    if (!currentLocation) {
      window.alert('Please enable location services first to load heatmap data.');
      return;
    }

    try {
      const response = await axios.get(`${API_BASE_URL}/crime/heatmap`, {
        params: {
          latitude: currentLocation.latitude,
          longitude: currentLocation.longitude,
          radius: 5000 // 5km radius
        }
      });
      
      setHeatmapData(response.data.heatmapData);
      console.log(`Loaded ${response.data.totalCrimes} crime reports for heatmap`);
    } catch (error) {
      console.error('Error loading heatmap data:', error);
      window.alert('Failed to load heatmap data. Please try again.');
    }
  };

  // HERE API Functions
  const getHereAddress = async (lat, lng) => {
    try {
      setHereLoading(true);
      const response = await axios.get(`${API_BASE_URL}/here/reverse-geocode`, {
        params: { lat, lng }
      });
      setHereAddress(response.data.address);
      console.log('✅ HERE Address:', response.data.address.formattedAddress);
      return response.data.address;
    } catch (error) {
      console.error('❌ HERE Reverse Geocoding error:', error);
      window.alert('Failed to get address from HERE API');
      return null;
    } finally {
      setHereLoading(false);
    }
  };

  const searchNearbyPlaces = async (lat, lng, categories = 'police,hospital,fire_station') => {
    try {
      setHereLoading(true);
      const response = await axios.get(`${API_BASE_URL}/here/nearby-places`, {
        params: { lat, lng, categories, radius: 2000 }
      });
      setNearbyPlaces(response.data.places);
      console.log(`✅ HERE Places: Found ${response.data.places.length} nearby places`);
      return response.data.places;
    } catch (error) {
      console.error('❌ HERE Places search error:', error);
      window.alert('Failed to search nearby places');
      return [];
    } finally {
      setHereLoading(false);
    }
  };

  const getTrafficConditions = async (lat, lng) => {
    try {
      setHereLoading(true);
      const response = await axios.get(`${API_BASE_URL}/here/traffic`, {
        params: { lat, lng, radius: 3000 }
      });
      setTrafficConditions(response.data.traffic);
      console.log(`✅ HERE Traffic: Found ${response.data.traffic.length} traffic incidents`);
      return response.data.traffic;
    } catch (error) {
      console.error('❌ HERE Traffic API error:', error);
      window.alert('Failed to get traffic conditions');
      return [];
    } finally {
      setHereLoading(false);
    }
  };

  const getWeatherConditions = async (lat, lng) => {
    try {
      setHereLoading(true);
      const response = await axios.get(`${API_BASE_URL}/here/weather`, {
        params: { lat, lng }
      });
      setWeatherConditions(response.data.weather);
      console.log('✅ HERE Weather:', response.data.weather.weatherDescription);
      return response.data.weather;
    } catch (error) {
      console.error('❌ HERE Weather API error:', error);
      window.alert('Failed to get weather conditions');
      return null;
    } finally {
      setHereLoading(false);
    }
  };

  const getSafeRoute = async (startLat, startLng, endLat, endLng) => {
    try {
      setHereLoading(true);
      const response = await axios.get(`${API_BASE_URL}/here/safe-route`, {
        params: { startLat, startLng, endLat, endLng, transportMode: 'car' }
      });
      setSafeRoute(response.data.route);
      console.log('✅ HERE Route: Safety score', response.data.route.safetyScore);
      return response.data.route;
    } catch (error) {
      console.error('❌ HERE Routing error:', error);
      window.alert('Failed to get safe route');
      return null;
    } finally {
      setHereLoading(false);
    }
  };

  const getMapImage = async (lat, lng, zoom = 15) => {
    try {
      setHereLoading(true);
      const response = await axios.get(`${API_BASE_URL}/here/map-image`, {
        params: { lat, lng, zoom, width: 400, height: 300 }
      });
      setMapImage(response.data.mapUrl);
      console.log('✅ HERE Map Image generated');
      return response.data.mapUrl;
    } catch (error) {
      console.error('❌ HERE Map Image error:', error);
      window.alert('Failed to generate map image');
      return null;
    } finally {
      setHereLoading(false);
    }
  };

  const loadAllHereData = async (lat, lng) => {
    if (!lat || !lng) {
      window.alert('Please enable location services first');
      return;
    }

    try {
      setHereLoading(true);
      console.log('🗺️ Loading all HERE API data for location:', lat, lng);
      
      // Load all HERE data in parallel
      const [address, places, traffic, weather, mapUrl] = await Promise.all([
        getHereAddress(lat, lng),
        searchNearbyPlaces(lat, lng),
        getTrafficConditions(lat, lng),
        getWeatherConditions(lat, lng),
        getMapImage(lat, lng)
      ]);

      console.log('✅ All HERE API data loaded successfully');
      window.alert(`HERE API data loaded!\nAddress: ${address?.formattedAddress}\nPlaces: ${places?.length || 0}\nTraffic: ${traffic?.length || 0}\nWeather: ${weather?.weatherDescription}`);
      
    } catch (error) {
      console.error('❌ Error loading HERE API data:', error);
      window.alert('Failed to load HERE API data');
    } finally {
      setHereLoading(false);
    }
  };
  
  // Live Location Sharing Functions
  const startLiveLocationSharing = async () => {
    try {
      console.log('📍 LIVE LOCATION: Starting live sharing for user', user.id);
      
      // Auto-enable location tracking if not already enabled
      if (!isTracking) {
        console.log('📍 LIVE LOCATION: Auto-enabling location tracking for live sharing');
        startTracking();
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
        if (currentLocation) {
          console.log('📍 LIVE LOCATION: Immediately updating location after starting session');
          console.log('📍 LIVE LOCATION: Session ID:', response.data.session.id);
          console.log('📍 LIVE LOCATION: Current location:', currentLocation.latitude, currentLocation.longitude);
          
          // Wait a moment for session to be fully stored
          await new Promise(resolve => setTimeout(resolve, 500));
          
          // Call updateLiveLocation directly
          try {
            const updateResponse = await axios.post(`${API_BASE_URL}/live-location/update`, {
              userId: user.id,
              latitude: currentLocation.latitude,
              longitude: currentLocation.longitude,
              address: currentLocation.address || 'Current Location'
            });
            console.log('✅ LIVE LOCATION: Immediate location update successful:', updateResponse.data);
          } catch (error) {
            console.error('❌ LIVE LOCATION: Error in immediate location update:', error);
            console.error('❌ LIVE LOCATION: Error response:', error.response?.data);
          }
        } else {
          console.log('⚠️ LIVE LOCATION: No current location available for immediate update');
        }
        
        window.alert(
          `Live Location Sharing Started!\n\nYour location is now being shared with ${response.data.emergencyContacts} emergency contacts.\n\nSession expires: ${new Date(response.data.session.endTime).toLocaleString()}`
        );
        
        console.log('✅ LIVE LOCATION: Sharing started successfully');
      }
    } catch (error) {
      console.error('❌ LIVE LOCATION: Error starting live sharing:', error);
      window.alert('Failed to start live location sharing');
    }
  };
  
  const stopLiveLocationSharing = async () => {
    try {
      console.log('📍 LIVE LOCATION: Stopping live sharing for user', user.id);
      
      const response = await axios.post(`${API_BASE_URL}/live-location/stop`, {
        userId: user.id
      });
      
      if (response.data.success) {
        setIsLiveSharing(false);
        setLiveSharingSession(null);
        
        window.alert('Live Location Sharing Stopped!\n\nYour location is no longer being shared with emergency contacts.');
        
        console.log('✅ LIVE LOCATION: Sharing stopped successfully');
      }
    } catch (error) {
      console.error('❌ LIVE LOCATION: Error stopping live sharing:', error);
      window.alert('Failed to stop live location sharing');
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('user');
    setUser(null);
    setIsLoggedIn(false);
    setIsLiveSharing(false);
    setLiveSharingSession(null);
    setCurrentLocation(null);
    setIsTracking(false);
    setNearbyDangerZones([]);
    setEmergencyAlerts([]);
    setGeofences([]);
    setCrimeReports([]);
    setHeatmapData([]);
    setActiveTab('dashboard');
  };
  
  const checkLiveSharingStatus = async () => {
    try {
      const response = await axios.get(`${API_BASE_URL}/live-location/status/${user.id}`);
      
      if (response.data.success && response.data.isActive) {
        setIsLiveSharing(true);
        setLiveSharingSession(response.data.session);
      } else {
        setIsLiveSharing(false);
        setLiveSharingSession(null);
      }
    } catch (error) {
      console.error('❌ LIVE LOCATION: Error checking status:', error);
    }
  };

  console.log('✅ LIVE LOCATION: Sharing status checked successfully', liveSharingSession);

  // Emergency Contacts Functions
  const loadEmergencyContacts = async () => {
    try {
      const response = await axios.get(`${API_BASE_URL}/user/${user.id}/emergency-contacts`);
      if (response.data.success) {
        setEmergencyContacts(response.data.contacts);
        console.log('✅ Emergency contacts loaded:', response.data.contacts);
      }
    } catch (error) {
      console.error('❌ Error loading emergency contacts:', error);
    }
  };

  const addEmergencyContact = async () => {
    try {
      console.log('🔄 Adding emergency contact:', {
        userId: user?.id,
        userName: user?.name,
        name: newContact.name,
        phone: newContact.phone,
        relationship: newContact.relationship
      });
      
      if (!user?.id) {
        console.error('❌ No user ID available');
        window.alert('Please log in first');
        return;
      }
      
      const response = await axios.post(`${API_BASE_URL}/emergency-contacts`, {
        userId: user.id,
        name: newContact.name,
        phone: newContact.phone,
        relationship: newContact.relationship
      });
      
      console.log('📱 Emergency contact response:', response.data);
      
      if (response.data.success) {
        setEmergencyContacts(prev => [...prev, response.data.contact]);
        setNewContact({ name: '', phone: '', relationship: '' });
        setShowAddContactModal(false);
        console.log('✅ Emergency contact added:', response.data.contact);
        window.alert('Emergency contact added successfully!');
      } else {
        console.error('❌ API returned success: false');
        window.alert('Failed to add emergency contact: ' + (response.data.error || 'Unknown error'));
      }
    } catch (error) {
      console.error('❌ Error adding emergency contact:', error);
      console.error('❌ Error response:', error.response?.data);
      console.error('❌ Error status:', error.response?.status);
      window.alert('Failed to add emergency contact: ' + (error.response?.data?.error || error.message));
    }
  };

  const deleteEmergencyContact = async (contactId) => {
    if (!window.confirm('Are you sure you want to delete this emergency contact?')) {
      return;
    }
    
    try {
      const response = await axios.delete(`${API_BASE_URL}/emergency-contacts/${contactId}`);
      if (response.data.success) {
        setEmergencyContacts(prev => prev.filter(contact => contact.id !== contactId));
        console.log('✅ Emergency contact deleted:', contactId);
        window.alert('Emergency contact deleted successfully!');
      }
    } catch (error) {
      console.error('❌ Error deleting emergency contact:', error);
      window.alert('Failed to delete emergency contact');
    }
  };

  const DashboardTab = () => (
    <div className="dashboard">
      <div className="status-grid">
        <div className="status-card">
          <h3>👤 User Profile</h3>
          <p><strong>Name:</strong> {user.name}</p>
          <p><strong>Phone:</strong> {user.phone}</p>
          <p><strong>Email:</strong> {user.email}</p>
          <p style={{fontSize: '12px', color: '#7f8c8d'}}>
            User ID: {user.id}
          </p>
        </div>
        
        <div className="status-card">
          <h3>📍 Location Status</h3>
          <p>{currentLocation ? 'Located' : 'No Location'}</p>
          <p>{isTracking ? '🟢 Tracking Active' : '🔴 Tracking Off'}</p>
          {currentLocation && (
            <p style={{fontSize: '12px', color: '#7f8c8d'}}>
              {currentLocation.latitude.toFixed(6)}, {currentLocation.longitude.toFixed(6)}
            </p>
          )}
        </div>
        
        <div className="status-card">
          <h3>🛡️ Safety Status</h3>
          <p>{nearbyDangerZones.length > 0 ? '⚠️ Danger Nearby' : '✅ Safe Area'}</p>
          <p>Emergency Contacts: {emergencyContacts.length}</p>
          <p style={{fontSize: '12px', color: '#7f8c8d'}}>
            {nearbyDangerZones.length} danger zones detected
          </p>
        </div>
        
        <div className="status-card">
          <h3>📱 Live Location Sharing</h3>
          <p>{isLiveSharing ? '📍 Sharing Active' : '🔴 Sharing Off'}</p>
          {isLiveSharing && liveSharingSession && (
            <p>Expires: {new Date(liveSharingSession.endTime).toLocaleTimeString()}</p>
          )}
          <p style={{fontSize: '12px', color: '#7f8c8d'}}>
            Duration: {liveSharingDuration / 60000}m
          </p>
        </div>
      </div>

      <div className="action-buttons">
        <button 
          className={`btn ${isTracking ? 'btn-danger' : 'btn-success'}`}
          onClick={isTracking ? stopTracking : startTracking}
        >
          {isTracking ? '🛑 Stop Location Monitoring' : '📍 Start Location Monitoring'}
        </button>
        
        <button className="btn btn-danger sos-btn" onClick={triggerSOS}>
          🆘 SOS
        </button>
      </div>
      
      <div className="live-sharing-section">
        <h3>📍 Live Location Sharing</h3>
        <p>Share your real-time location with emergency contacts</p>
        
        {/* Duration Selection */}
        <div className="interval-selection">
          <label className="interval-label">Sharing Duration:</label>
          <div className="interval-buttons">
            <button 
              className={`interval-btn ${liveSharingDuration === 900000 ? 'active' : ''}`}
              onClick={() => setLiveSharingDuration(900000)}
            >
              15m
            </button>
            <button 
              className={`interval-btn ${liveSharingDuration === 1800000 ? 'active' : ''}`}
              onClick={() => setLiveSharingDuration(1800000)}
            >
              30m
            </button>
            <button 
              className={`interval-btn ${liveSharingDuration === 3600000 ? 'active' : ''}`}
              onClick={() => setLiveSharingDuration(3600000)}
            >
              1h
            </button>
            <button 
              className={`interval-btn ${liveSharingDuration === 7200000 ? 'active' : ''}`}
              onClick={() => setLiveSharingDuration(7200000)}
            >
              2h
            </button>
          </div>
          <p className="interval-description">
            How long to share your location (auto-stops after duration)
          </p>
        </div>
        
        
        <div className="live-sharing-controls">
          {!isLiveSharing ? (
            <button 
              className="btn btn-primary live-sharing-btn" 
              onClick={startLiveLocationSharing}
            >
              📍 Start Live Sharing
            </button>
          ) : (
            <button 
              className="btn btn-secondary live-sharing-btn" 
              onClick={stopLiveLocationSharing}
            >
              🛑 Stop Live Sharing
            </button>
          )}
        </div>
        
        {isLiveSharing && liveSharingSession && (
          <div className="live-sharing-info">
            <h4>Session Details:</h4>
            <p><strong>Session ID:</strong> {liveSharingSession.id}</p>
            <p><strong>Started:</strong> {new Date(liveSharingSession.startTime).toLocaleString()}</p>
            <p><strong>Expires:</strong> {new Date(liveSharingSession.endTime).toLocaleString()}</p>
            <p><strong>Share URL:</strong> <a href={liveSharingSession.shareUrl} target="_blank" rel="noopener noreferrer">{liveSharingSession.shareUrl}</a></p>
          </div>
        )}
      </div>

      {currentLocation && (
        <div className="location-info">
          <h3>Current Location</h3>
          <p>Latitude: {currentLocation.latitude.toFixed(6)}</p>
          <p>Longitude: {currentLocation.longitude.toFixed(6)}</p>
          <p>Address: {currentLocation.address}</p>
        </div>
      )}

      {nearbyDangerZones.length > 0 && (
        <div className="danger-alert">
          <h3>⚠️ Danger Zones Nearby</h3>
          {nearbyDangerZones.map(zone => (
            <div key={zone.id} className="danger-zone">
              <h4>{zone.name}</h4>
              <p>Type: {zone.type}</p>
              <p>Severity: {zone.severity}</p>
              <p>{zone.description}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  const GeofencingTab = () => (
    <div className="geofencing">
      <div className="geofencing-header">
        <h2>SafeHER Geofencing</h2>
      </div>
      
      <div className="action-buttons">
        <button 
          className={`btn ${isTracking ? 'btn-warning' : 'btn-primary'}`} 
          onClick={isTracking ? createGeofence : startTracking}
        >
          {isTracking ? '🚧 Create Geofence' : '📍 Enable Location Tracking'}
        </button>
        
        <button className="btn btn-secondary" onClick={loadGeofences}>
          🔄 Refresh List
        </button>
      </div>
      
      <div className="geofences-section">
        <div className="section-header">
          <h3>Your Geofences</h3>
          <span className="geofence-count">
            {geofences.length} geofence{geofences.length !== 1 ? 's' : ''}
          </span>
        </div>
        
        {geofences.length > 0 ? (
          <div className="geofence-list">
            {geofences.map(geofence => (
              <div key={geofence.id} className="geofence-item">
                <div className="geofence-header">
                  <div className="geofence-icon">📍</div>
                  <div className="geofence-info">
                    <h4 className="geofence-name">{geofence.name}</h4>
                    <p className="geofence-details">Radius: {geofence.radius}m</p>
                    <p className="geofence-location">
                      {geofence.latitude.toFixed(6)}, {geofence.longitude.toFixed(6)}
                    </p>
                    <p className="geofence-date">
                      Created: {new Date(geofence.created_at).toLocaleDateString()}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="empty-geofences">
            <div className="empty-geofences-icon">🚧</div>
            <h3 className="empty-geofences-title">No Geofences Yet</h3>
            <p className="empty-geofences-text">
              Create your first geofence to start monitoring safe zones
            </p>
            <button 
              className="btn btn-primary"
              onClick={isTracking ? createGeofence : startTracking}
            >
              {isTracking ? "Create Your First Geofence" : "Enable Location Tracking"}
            </button>
          </div>
        )}
      </div>
    </div>
  );

  const CrimeReportingTab = () => (
    <div className="crime-reporting">
      <h2>Crime Reporting</h2>
      <button className="btn btn-primary" onClick={reportCrime}>
        Report Crime
      </button>
      
      <button className="btn btn-secondary" onClick={loadCrimeReports}>
        View Reports
      </button>
      
      <div className="crime-reports">
        {crimeReports.map(report => (
          <div key={report.id} className="crime-report">
            <h3>{report.crimeType}</h3>
            <p>Severity: {report.severity}</p>
            <p>Description: {report.description}</p>
            <p>Status: {report.status}</p>
            <p>Time: {new Date(report.timestamp).toLocaleString()}</p>
          </div>
        ))}
      </div>
    </div>
  );

  const HeatmapTab = () => (
    <div className="heatmap">
      <div className="heatmap-header">
        <h2>Crime Heatmap</h2>
        <div className="heatmap-controls">
          <button className="btn btn-primary" onClick={loadHeatmapData}>
            🔄 Load Heatmap Data
          </button>
          <span className="heatmap-info">
            {heatmapData.length > 0 ? `${heatmapData.length} incidents found` : 'No data loaded'}
          </span>
        </div>
      </div>

      {currentLocation && (
        <div className="location-context">
          <h3>📍 Current Location Context</h3>
          <p>Lat: {currentLocation.latitude.toFixed(6)}</p>
          <p>Lng: {currentLocation.longitude.toFixed(6)}</p>
          <p>Searching within 5km radius</p>
        </div>
      )}

      {heatmapData.length > 0 ? (
        <div className="heatmap-container">
          <div className="heatmap-legend">
            <h3>Crime Density Legend</h3>
            <div className="legend-items">
              <div className="legend-item">
                <div className="legend-color high"></div>
                <span>High Severity (3+ incidents)</span>
              </div>
              <div className="legend-item">
                <div className="legend-color medium"></div>
                <span>Medium Severity (2 incidents)</span>
              </div>
              <div className="legend-item">
                <div className="legend-color low"></div>
                <span>Low Severity (1 incident)</span>
              </div>
            </div>
          </div>

          <div className="heatmap-grid">
            {heatmapData.map((crime, index) => (
              <div 
                key={index} 
                className={`heatmap-point ${crime.weight === 3 ? 'high' : crime.weight === 2 ? 'medium' : 'low'}`}
                title={`${crime.crimeType} - ${new Date(crime.timestamp).toLocaleDateString()}`}
              >
                <div className="point-content">
                  <span className="crime-type">{crime.crimeType}</span>
                  <span className="crime-date">{new Date(crime.timestamp).toLocaleDateString()}</span>
                </div>
              </div>
            ))}
          </div>

          <div className="heatmap-stats">
            <h3>Crime Statistics</h3>
            <div className="stats-grid">
              <div className="stat-item">
                <span className="stat-number">{heatmapData.filter(c => c.weight === 3).length}</span>
                <span className="stat-label">High Severity</span>
              </div>
              <div className="stat-item">
                <span className="stat-number">{heatmapData.filter(c => c.weight === 2).length}</span>
                <span className="stat-label">Medium Severity</span>
              </div>
              <div className="stat-item">
                <span className="stat-number">{heatmapData.filter(c => c.weight === 1).length}</span>
                <span className="stat-label">Low Severity</span>
              </div>
              <div className="stat-item">
                <span className="stat-number">{heatmapData.length}</span>
                <span className="stat-label">Total Incidents</span>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="no-data">
          <div className="no-data-icon">🗺️</div>
          <h3>No Heatmap Data</h3>
          <p>Click "Load Heatmap Data" to view crime incidents in your area</p>
          {!currentLocation && (
            <p className="warning">⚠️ Enable location services first</p>
          )}
        </div>
      )}
    </div>
  );

  // HERE API Tab removed - functionality integrated into other tabs

  const EmergencyTab = () => (
    <div className="emergency">
      <div className="emergency-header">
        <h2>🚨 Emergency Contacts</h2>
        <p>Manage your emergency contacts for SOS alerts and live location sharing</p>
      </div>
      
      <div className="emergency-controls">
        <button 
          className="btn btn-primary" 
          onClick={() => setShowAddContactModal(true)}
        >
          ➕ Add Emergency Contact
        </button>
        
        <button 
          className="btn btn-secondary" 
          onClick={loadEmergencyContacts}
        >
          🔄 Refresh Contacts
        </button>
      </div>
      
      <div className="emergency-contacts-section">
        <div className="section-header">
          <h3>Your Emergency Contacts</h3>
          <span className="contact-count">
            {emergencyContacts.length} contact{emergencyContacts.length !== 1 ? 's' : ''}
          </span>
        </div>
        
        {emergencyContacts.length > 0 ? (
          <div className="contacts-list">
            {emergencyContacts.map(contact => (
              <div key={contact.id} className="contact-item">
                <div className="contact-header">
                  <div className="contact-icon">👤</div>
                  <div className="contact-info">
                    <h4 className="contact-name">{contact.name}</h4>
                    <p className="contact-phone">{contact.phone}</p>
                    <p className="contact-relationship">{contact.relationship}</p>
                  </div>
                </div>
                
                <div className="contact-actions">
                  <button 
                    className="btn btn-danger btn-sm"
                    onClick={() => deleteEmergencyContact(contact.id)}
                  >
                    🗑️ Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="empty-contacts">
            <div className="empty-contacts-icon">📞</div>
            <h3 className="empty-contacts-title">No Emergency Contacts</h3>
            <p className="empty-contacts-text">
              Add emergency contacts to receive SOS alerts and live location sharing
            </p>
            <button 
              className="btn btn-primary"
              onClick={() => setShowAddContactModal(true)}
            >
              Add Your First Contact
            </button>
          </div>
        )}
      </div>
      
    </div>
  );


  if (!isLoggedIn) {
    return <LoginScreen onLogin={handleMobileLogin} />;
  }

  return (
    <div className="app">
      <header className="app-header">
        <div className="header-left">
          <h1>🛡️ SafeHER</h1>
          <span className="app-tagline">Women Safety Platform</span>
        </div>
        <div className="user-info">
          <div className="user-details">
            <span className="user-name">Welcome, {user.name}</span>
            <span className="user-phone">{user.phone}</span>
          </div>
          <button className="btn btn-sm logout-btn" onClick={handleLogout}>
            🚪 Logout
          </button>
        </div>
      </header>

      <nav className="tab-nav">
        <button 
          className={`tab-btn ${activeTab === 'dashboard' ? 'active' : ''}`}
          onClick={() => setActiveTab('dashboard')}
        >
          📊 Dashboard
        </button>
        <button 
          className={`tab-btn ${activeTab === 'geofencing' ? 'active' : ''}`}
          onClick={() => setActiveTab('geofencing')}
        >
          🚧 Geofencing
        </button>
        <button 
          className={`tab-btn ${activeTab === 'crime' ? 'active' : ''}`}
          onClick={() => setActiveTab('crime')}
        >
          📝 Crime Reporting
        </button>
        <button 
          className={`tab-btn ${activeTab === 'heatmap' ? 'active' : ''}`}
          onClick={() => setActiveTab('heatmap')}
        >
          🗺️ Crime Heatmap
        </button>
        <button 
          className={`tab-btn ${activeTab === 'emergency' ? 'active' : ''}`}
          onClick={() => setActiveTab('emergency')}
        >
          🚨 Emergency
        </button>
      </nav>

      <main className="main-content">
        {activeTab === 'dashboard' && <DashboardTab />}
        {activeTab === 'geofencing' && <GeofencingTab />}
        {activeTab === 'crime' && <CrimeReportingTab />}
        {activeTab === 'heatmap' && <HeatmapTab />}
        {activeTab === 'emergency' && <EmergencyTab />}
      </main>
      
      {/* Add Contact Modal - Outside main content to prevent re-rendering */}
      {showAddContactModal && (
        <div className="modal-overlay">
          <div className="modal">
            <div className="modal-header">
              <h3>Add Emergency Contact</h3>
              <button 
                className="modal-close"
                onClick={() => setShowAddContactModal(false)}
              >
                ✕
              </button>
            </div>
            
            <div className="modal-body">
              <div className="form-group">
                <label>Name:</label>
                <input 
                  type="text"
                  value={newContact.name}
                  onChange={(e) => setNewContact({...newContact, name: e.target.value})}
                  placeholder="Enter contact name"
                />
              </div>
              
              <div className="form-group">
                <label>Phone Number:</label>
                <input 
                  type="tel"
                  value={newContact.phone}
                  onChange={(e) => setNewContact({...newContact, phone: e.target.value})}
                  placeholder="Enter phone number"
                />
              </div>
              
              <div className="form-group">
                <label>Relationship:</label>
                <select 
                  value={newContact.relationship}
                  onChange={(e) => setNewContact({...newContact, relationship: e.target.value})}
                >
                  <option value="">Select relationship</option>
                  <option value="Family">Family</option>
                  <option value="Friend">Friend</option>
                  <option value="Partner">Partner</option>
                  <option value="Guardian">Guardian</option>
                  <option value="Other">Other</option>
                </select>
              </div>
            </div>
            
            <div className="modal-footer">
              <button 
                className="btn btn-secondary"
                onClick={() => setShowAddContactModal(false)}
              >
                Cancel
              </button>
              
              <button 
                className="btn btn-primary"
                onClick={addEmergencyContact}
                disabled={!newContact.name || !newContact.phone}
              >
                Add Contact
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
