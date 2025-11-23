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
  const [mumbaiHeatmapData, setMumbaiHeatmapData] = useState(null);
  const [activeTab, setActiveTab] = useState('dashboard');
  
  // HERE API States
  const [hereAddress, setHereAddress] = useState(null);
  const [nearbyPlaces, setNearbyPlaces] = useState([]);
  const [trafficConditions, setTrafficConditions] = useState([]);
  const [weatherConditions, setWeatherConditions] = useState(null);
  const [safeRoute, setSafeRoute] = useState(null);
  const [mapImage, setMapImage] = useState(null);
  const [hereLoading, setHereLoading] = useState(false);
  
  // Route Avoidance States
  const [routePlanning, setRoutePlanning] = useState(false);
  const [startLocation, setStartLocation] = useState('');
  const [endLocation, setEndLocation] = useState('');
  const [suggestedRoute, setSuggestedRoute] = useState(null);
  const [routeLoading, setRouteLoading] = useState(false);
  const [avoidanceSuggestions, setAvoidanceSuggestions] = useState([]);
  const [routePolyline, setRoutePolyline] = useState(null);
  const [routeMarkers, setRouteMarkers] = useState([]);
  const [dangerZoneAlerts, setDangerZoneAlerts] = useState([]);
  const [bannerNotification, setBannerNotification] = useState(null);
  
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

    newSocket.on('danger_zone_alert', (data) => {
      console.log('🚨 Danger zone alert received:', data);
      handleDangerZoneAlert(data);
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
    try {
      console.log('🗺️ Loading Mumbai heatmap data...');
      const response = await axios.get(`${API_BASE_URL}/crime/mumbai-heatmap`);
      
      if (response.data.success) {
        setMumbaiHeatmapData(response.data);
        console.log('✅ Mumbai heatmap data loaded:', response.data);
        console.log(`📊 Loaded ${response.data.heatmapData.length} heatmap points with ${response.data.crimeStats.totalCrimes} total crimes`);
        
        // Initialize map after data is loaded
        setTimeout(() => {
          console.log('🗺️ Auto-initializing map with new data...');
          initializeLeafletMap();
        }, 1000);
      } else {
        throw new Error(response.data.error || 'Failed to load Mumbai heatmap data');
      }
    } catch (error) {
      console.error('❌ Error loading Mumbai heatmap data:', error);
      window.alert('Failed to load Mumbai heatmap data. Please try again.');
    }
  };

  // HERE Maps Integration Functions
  const initializeLeafletMap = () => {
    console.log('🗺️ Initializing Leaflet Map...');
    console.log('Heatmap data available:', !!mumbaiHeatmapData);
    
    if (!mumbaiHeatmapData) {
      console.log('⚠️ No heatmap data available for map initialization');
      return;
    }

    try {
      // Load Leaflet CSS and JS if not already loaded
      if (!window.L) {
        console.log('📡 Loading Leaflet scripts...');
        
        // Load CSS
        const cssLink = document.createElement('link');
        cssLink.rel = 'stylesheet';
        cssLink.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
        cssLink.integrity = 'sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=';
        cssLink.crossOrigin = '';
        document.head.appendChild(cssLink);
        
        // Load JS
        const script = document.createElement('script');
        script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
        script.integrity = 'sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=';
        script.crossOrigin = '';
        script.onload = () => {
          console.log('✅ Leaflet loaded');
          createLeafletMap();
        };
        script.onerror = (error) => {
          console.error('❌ Error loading Leaflet:', error);
        };
        document.head.appendChild(script);
      } else {
        console.log('✅ Leaflet already loaded');
        createLeafletMap();
      }
    } catch (error) {
      console.error('❌ Error initializing Leaflet Map:', error);
    }
  };

  const createLeafletMap = () => {
    try {
      console.log('🗺️ Creating Leaflet Map instance...');
      
      // Check if map container exists
      const mapContainer = document.getElementById('mumbai-crime-map');
      if (!mapContainer) {
        console.error('❌ Map container not found: #mumbai-crime-map');
        return;
      }
      console.log('✅ Map container found');
      
      // Mumbai center coordinates
      const mumbaiCenter = [19.0760, 72.8777];
      console.log('📍 Mumbai center:', mumbaiCenter);
      
      // Initialize the map
      console.log('🗺️ Creating map instance...');
      const map = window.L.map('mumbai-crime-map').setView(mumbaiCenter, 11);
      console.log('✅ Map instance created');

      // Add OpenStreetMap tiles
      window.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© OpenStreetMap contributors'
      }).addTo(map);
      console.log('✅ Map tiles added');

      // Store map reference for later use
      window.mumbaiCrimeMap = map;
      console.log('✅ Map reference stored globally');

      // Add crime markers after map is ready
      console.log('⏰ Scheduling marker addition in 1 second...');
      setTimeout(() => {
        console.log('🎯 Timeout reached, adding crime markers...');
        addCrimeMarkersToLeafletMap(map);
      }, 1000);

      console.log('✅ Leaflet Map initialized successfully');
    } catch (error) {
      console.error('❌ Error creating Leaflet Map:', error);
      console.error('Error details:', error.message);
      console.error('Stack trace:', error.stack);
    }
  };

  const addCrimeMarkersToLeafletMap = (map) => {
    if (!mumbaiHeatmapData || !map) {
      console.log('⚠️ Cannot add markers: missing data or map');
      return;
    }

    try {
      console.log(`🗺️ Adding ${mumbaiHeatmapData.heatmapData.length} crime markers to Leaflet map...`);
      
      // Clear existing markers
      map.eachLayer((layer) => {
        if (layer instanceof window.L.Marker) {
          map.removeLayer(layer);
        }
      });
      console.log('🗑️ Cleared existing markers');

      // Add crime markers
      let markersAdded = 0;
      mumbaiHeatmapData.heatmapData.forEach((point, index) => {
        const marker = createLeafletCrimeMarker(point, index);
        if (marker) {
          marker.addTo(map);
          markersAdded++;
        }
      });

      console.log(`✅ Successfully added ${markersAdded} crime markers to map`);
      
      // Show some statistics
      const crimeStats = mumbaiHeatmapData.crimeStats;
      console.log(`📊 Crime Statistics: ${crimeStats.totalCrimes} total crimes, ${crimeStats.criticalCrimes} critical, ${crimeStats.highCrimes} high severity`);
      
    } catch (error) {
      console.error('❌ Error adding crime markers:', error);
    }
  };

  const createLeafletCrimeMarker = (point, index) => {
    try {
      console.log(`🎯 Creating Leaflet marker ${index + 1}: ${point.area} (${point.latitude}, ${point.longitude}) - Density: ${point.crime_density}`);
      
      // Determine marker color based on crime density
      let markerColor = '#90EE90'; // Safe - Green
      if (point.crime_density >= 10) markerColor = '#8B0000'; // Critical - Dark Red
      else if (point.crime_density >= 7) markerColor = '#DC143C'; // High - Red
      else if (point.crime_density >= 4) markerColor = '#FF8C00'; // Medium - Orange
      else if (point.crime_density >= 2) markerColor = '#FFD700'; // Low - Yellow

      console.log(`🎨 Marker color: ${markerColor} for density ${point.crime_density}`);

      // Create custom marker icon
      const icon = window.L.divIcon({
        className: 'custom-crime-marker',
        html: `
          <div style="
            background-color: ${markerColor};
            width: 24px;
            height: 24px;
            border-radius: 50%;
            border: 2px solid white;
            display: flex;
            align-items: center;
            justify-content: center;
            color: white;
            font-size: 10px;
            font-weight: bold;
            box-shadow: 0 2px 4px rgba(0,0,0,0.3);
          ">
            ${point.crime_density}
          </div>
        `,
        iconSize: [24, 24],
        iconAnchor: [12, 12]
      });

      console.log(`✅ Leaflet icon created for marker ${index + 1}`);
      
      const marker = window.L.marker([point.latitude, point.longitude], { icon: icon });
      console.log(`✅ Leaflet marker object created for ${point.area}`);

      // Add click event with crime details
      marker.on('click', () => {
        console.log(`🖱️ Marker clicked: ${point.area}`);
        showCrimeDetails(point);
      });

      return marker;
    } catch (error) {
      console.error(`❌ Error creating Leaflet marker ${index + 1} for ${point.area}:`, error);
      return null;
    }
  };

  const showCrimeDetails = (point) => {
    const details = `
      <div style="padding: 10px; max-width: 250px;">
        <h4 style="margin: 0 0 10px 0; color: #2c3e50;">${point.area}</h4>
        <p style="margin: 5px 0;"><strong>Crime Density:</strong> ${point.crime_density}</p>
        <p style="margin: 5px 0;"><strong>Safety Score:</strong> ${point.safety_score}/100</p>
        <p style="margin: 5px 0;"><strong>Dominant Crime:</strong> ${point.dominant_crime_type.replace('_', ' ')}</p>
        <p style="margin: 5px 0;"><strong>Coordinates:</strong> ${point.latitude.toFixed(4)}, ${point.longitude.toFixed(4)}</p>
      </div>
    `;
    
    // Create and show info bubble
    if (window.mumbaiCrimeMap) {
      const bubble = new window.H.ui.InfoBubble(
        { lat: point.latitude, lng: point.longitude },
        { content: details }
      );
      window.mumbaiCrimeMap.getUi().addBubble(bubble);
    }
  };

  const updateMapMarkers = () => {
    console.log('🔄 Updating crime markers...');
    console.log('Map instance:', !!window.mumbaiCrimeMap);
    console.log('Heatmap data:', !!mumbaiHeatmapData);
    
    if (!mumbaiHeatmapData) {
      console.log('⚠️ No heatmap data available. Loading data first...');
      loadHeatmapData();
      return;
    }
    
    if (!window.mumbaiCrimeMap) {
      console.log('⚠️ Map not initialized. Initializing map first...');
      initializeLeafletMap();
      return;
    }
    
    console.log('✅ Both map and data available. Updating markers...');
    addCrimeMarkersToLeafletMap(window.mumbaiCrimeMap);
  };

  // Route display functions
  const displayRouteOnMap = () => {
    console.log('🗺️ displayRouteOnMap called');
    console.log('Map available:', !!window.mumbaiCrimeMap);
    console.log('Route polyline available:', !!routePolyline);
    console.log('Route markers available:', !!routeMarkers);
    console.log('Route polyline data:', routePolyline);
    console.log('Route markers data:', routeMarkers);
    
    if (!window.mumbaiCrimeMap) {
      console.log('❌ Cannot display route: map not available');
      return;
    }
    
    if (!routePolyline || !Array.isArray(routePolyline) || routePolyline.length === 0) {
      console.log('❌ Cannot display route: invalid polyline data');
      console.log('Polyline type:', typeof routePolyline);
      console.log('Polyline length:', routePolyline?.length);
      return;
    }
    
    if (!routeMarkers || !Array.isArray(routeMarkers) || routeMarkers.length === 0) {
      console.log('❌ Cannot display route: invalid markers data');
      console.log('Markers type:', typeof routeMarkers);
      console.log('Markers length:', routeMarkers?.length);
      return;
    }

    try {
      console.log('🗺️ Displaying route on map...');
      console.log('Polyline points:', routePolyline.length);
      console.log('First polyline point:', routePolyline[0]);
      console.log('Last polyline point:', routePolyline[routePolyline.length - 1]);
      
      // Clear existing route
      if (window.routePolylineLayer) {
        window.mumbaiCrimeMap.removeLayer(window.routePolylineLayer);
        console.log('🗑️ Cleared existing polyline layer');
      }
      if (window.routeMarkersLayer) {
        window.mumbaiCrimeMap.removeLayer(window.routeMarkersLayer);
        console.log('🗑️ Cleared existing markers layer');
      }

      // Hide crime markers for better route visibility
      if (window.crimeMarkersLayer) {
        window.mumbaiCrimeMap.removeLayer(window.crimeMarkersLayer);
        console.log('🔍 Crime markers hidden for route visibility');
      }

      // Create route polyline
      console.log('🛣️ Creating polyline with', routePolyline.length, 'points');
      window.routePolylineLayer = window.L.polyline(routePolyline, {
        color: '#2E86AB',
        weight: 6,
        opacity: 0.9,
        smoothFactor: 1
      }).addTo(window.mumbaiCrimeMap);
      console.log('✅ Polyline layer created and added to map');

      // Create route markers
      console.log('📍 Creating route markers:', routeMarkers.length);
      window.routeMarkersLayer = window.L.layerGroup();
      
      routeMarkers.forEach((marker, index) => {
        console.log(`📍 Creating marker ${index + 1}:`, marker);
        
        const icon = window.L.divIcon({
          className: 'route-marker',
          html: `
            <div style="
              background-color: ${marker.type === 'start' ? '#27ae60' : '#e74c3c'};
              width: 24px;
              height: 24px;
              border-radius: 50%;
              border: 4px solid white;
              display: flex;
              align-items: center;
              justify-content: center;
              color: white;
              font-size: 14px;
              font-weight: bold;
              box-shadow: 0 3px 8px rgba(0,0,0,0.4);
            ">
              ${marker.type === 'start' ? 'S' : 'E'}
            </div>
          `,
          iconSize: [24, 24],
          iconAnchor: [12, 12]
        });

        const routeMarker = window.L.marker([marker.lat, marker.lng], { icon: icon });
        routeMarker.bindPopup(`<strong>${marker.label}</strong><br>${marker.lat.toFixed(6)}, ${marker.lng.toFixed(6)}`);
        window.routeMarkersLayer.addLayer(routeMarker);
        console.log(`✅ Marker ${index + 1} created and added to layer`);
      });

      window.routeMarkersLayer.addTo(window.mumbaiCrimeMap);
      console.log('✅ Markers layer added to map');

      // Fit map to show entire route
      const group = new window.L.featureGroup([window.routePolylineLayer, window.routeMarkersLayer]);
      const bounds = group.getBounds();
      console.log('🗺️ Route bounds:', bounds);
      window.mumbaiCrimeMap.fitBounds(bounds.pad(0.1));
      console.log('✅ Map fitted to route bounds');

      console.log('✅ Route displayed on map successfully (crime markers hidden)');
    } catch (error) {
      console.error('❌ Error displaying route on map:', error);
      console.error('Error details:', error.message);
      console.error('Stack trace:', error.stack);
    }
  };

  const clearRouteFromMap = () => {
    if (window.mumbaiCrimeMap) {
      if (window.routePolylineLayer) {
        window.mumbaiCrimeMap.removeLayer(window.routePolylineLayer);
        window.routePolylineLayer = null;
      }
      if (window.routeMarkersLayer) {
        window.mumbaiCrimeMap.removeLayer(window.routeMarkersLayer);
        window.routeMarkersLayer = null;
      }
      
      // Restore crime markers when route is cleared
      if (window.crimeMarkersLayer && mumbaiHeatmapData && mumbaiHeatmapData.length > 0) {
        window.mumbaiCrimeMap.addLayer(window.crimeMarkersLayer);
        console.log('🔍 Crime markers restored after route cleared');
      }
      
      console.log('🗑️ Route cleared from map');
    }
  };

  // Show banner notification
  const showBannerNotification = (notification) => {
    const bannerAlert = {
      id: Date.now(),
      type: notification.details?.severity || 'medium',
      title: notification.title,
      message: notification.message,
      zoneName: notification.details?.zoneName,
      distance: notification.details?.distance,
      timestamp: new Date()
    };
    
    setBannerNotification(bannerAlert);
    
    // Auto-hide banner after 10 seconds
    setTimeout(() => {
      setBannerNotification(null);
    }, 10000);
  };

  // Handle danger zone alerts
  const handleDangerZoneAlert = (data) => {
    if (data.success && data.notifications) {
      console.log(`🚨 Received ${data.notifications.length} danger zone alerts`);
      
      // Add notifications to state
      setDangerZoneAlerts(prev => [...data.notifications, ...prev.slice(0, 9)]);
      
      // Show banner notification for the first alert
      if (data.notifications.length > 0) {
        showBannerNotification(data.notifications[0]);
      }
      
      // Show browser notification for each alert
      data.notifications.forEach(notification => {
        if (Notification.permission === 'granted') {
          new Notification(notification.title, {
            body: notification.message,
            icon: '/favicon.ico',
            tag: `danger-zone-${notification.details.zoneId}`,
            requireInteraction: true
          });
        } else if (Notification.permission !== 'denied') {
          Notification.requestPermission().then(permission => {
            if (permission === 'granted') {
              new Notification(notification.title, {
                body: notification.message,
                icon: '/favicon.ico',
                tag: `danger-zone-${notification.details.zoneId}`,
                requireInteraction: true
              });
            }
          });
        }
      });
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

  // Polyline decoding function (from HERE API)
  const decodePolyline = (polyline) => {
    console.log('🔍 Decoding polyline:', polyline.substring(0, 50) + '...');
    const points = [];
    let index = 0;
    let lat = 0;
    let lng = 0;
    
    try {
      while (index < polyline.length) {
        let b, shift = 0, result = 0;
        do {
          b = polyline.charCodeAt(index++) - 63;
          result |= (b & 0x1f) << shift;
          shift += 5;
        } while (b >= 0x20);
        const dlat = ((result & 1) ? ~(result >> 1) : (result >> 1));
        lat += dlat;
        
        shift = 0;
        result = 0;
        do {
          b = polyline.charCodeAt(index++) - 63;
          result |= (b & 0x1f) << shift;
          shift += 5;
        } while (b >= 0x20);
        const dlng = ((result & 1) ? ~(result >> 1) : (result >> 1));
        lng += dlng;
        
        points.push([lat / 1e5, lng / 1e5]);
      }
      
      console.log(`✅ Polyline decoded successfully: ${points.length} points`);
      console.log('📍 First few points:', points.slice(0, 3));
      console.log('📍 Last few points:', points.slice(-3));
      
      return points;
    } catch (error) {
      console.error('❌ Error decoding polyline:', error);
      console.error('❌ Polyline data:', polyline);
      return [];
    }
  };

  // Route Avoidance Functions
  const calculateRouteWithAvoidance = async (startLat, startLng, endLat, endLng) => {
    try {
      setRouteLoading(true);
      console.log('🛣️ Calculating route with crime avoidance...');
      
      // Get the safe route from HERE API
      const route = await getSafeRoute(startLat, startLng, endLat, endLng);
      console.log('🔍 Route received from API:', route);
      
      if (route) {
        console.log('✅ HERE Route received:', route);
        
        // Decode polyline for map display
        if (route.polyline) {
          console.log('📍 Raw polyline from HERE API:', route.polyline);
          const decodedPolyline = decodePolyline(route.polyline);
          setRoutePolyline(decodedPolyline);
          console.log('📍 Route polyline decoded:', decodedPolyline.length, 'points');
          console.log('📍 First few polyline points:', decodedPolyline.slice(0, 3));
        } else {
          console.log('❌ No polyline data in route response, creating simple route line');
          // Create a simple straight line between start and end points
          const simpleRoute = [
            [startLat, startLng],
            [endLat, endLng]
          ];
          setRoutePolyline(simpleRoute);
          console.log('📍 Simple route line created:', simpleRoute);
        }
        
        // Create route markers for start and end points
        console.log('📍 Creating markers with coordinates:', { startLat, startLng, endLat, endLng });
        const markers = [
          { lat: startLat, lng: startLng, type: 'start', label: 'Start' },
          { lat: endLat, lng: endLng, type: 'end', label: 'End' }
        ];
        setRouteMarkers(markers);
        console.log('📍 Route markers created:', markers);
        
        // Get crime data for avoidance suggestions
        const response = await axios.get(`${API_BASE_URL}/crime/mumbai-heatmap`);
        const crimeData = response.data.heatmapData;
        
        // Analyze route for crime hotspots
        const suggestions = analyzeRouteForCrimeHotspots(route, crimeData);
        setAvoidanceSuggestions(suggestions);
        
        // Create the route object with all necessary data
        const routeWithSuggestions = {
          ...route,
          avoidanceSuggestions: suggestions
        };
        
        // If route has low safety score, suggest alternatives
        if (route.safetyScore < 70) {
          const alternatives = await getAlternativeRoutes(startLat, startLng, endLat, endLng);
          routeWithSuggestions.alternatives = alternatives;
        }
        
        console.log('📋 Setting suggested route:', routeWithSuggestions);
        setSuggestedRoute(routeWithSuggestions);
        
        // Display route on map
        setTimeout(() => {
          displayRouteOnMap();
        }, 500); // Small delay to ensure state is updated
        
        console.log('✅ Route calculated with avoidance suggestions');
        return routeWithSuggestions;
      }
      
      console.log('❌ No route received from API');
      return null;
    } catch (error) {
      console.error('❌ Error calculating route with avoidance:', error);
      return null;
    } finally {
      setRouteLoading(false);
    }
  };

  const analyzeRouteForCrimeHotspots = (route, crimeData) => {
    const suggestions = [];
    
    // This is a simplified analysis - in a real implementation, you'd decode the polyline
    // and check each point against crime data
    if (route.safetyScore < 50) {
      suggestions.push({
        type: 'high_risk',
        message: 'Route passes through high-crime areas',
        recommendation: 'Consider alternative route or travel during daylight hours'
      });
    } else if (route.safetyScore < 70) {
      suggestions.push({
        type: 'medium_risk',
        message: 'Route has some crime-prone sections',
        recommendation: 'Stay alert and avoid isolated areas'
      });
    }
    
    // Add time-based suggestions
    const currentHour = new Date().getHours();
    if (currentHour >= 22 || currentHour <= 5) {
      suggestions.push({
        type: 'time_risk',
        message: 'Traveling during night hours',
        recommendation: 'Consider using well-lit main roads and avoid shortcuts'
      });
    }
    
    return suggestions;
  };

  const getAlternativeRoutes = async (startLat, startLng, endLat, endLng) => {
    // This would typically call the HERE API with different routing options
    // For now, we'll return a mock alternative
    return [{
      distance: 0,
      duration: 0,
      safetyScore: 85,
      description: 'Alternative route via main roads'
    }];
  };

  const startRoutePlanning = () => {
    setRoutePlanning(true);
    setSuggestedRoute(null);
    setAvoidanceSuggestions([]);
  };

  const cancelRoutePlanning = () => {
    setRoutePlanning(false);
    setStartLocation('');
    setEndLocation('');
    setSuggestedRoute(null);
    setAvoidanceSuggestions([]);
  };

  const planRoute = async () => {
    if (!startLocation || !endLocation) {
      alert('Please enter both start and end locations');
      return;
    }
    
    try {
      // Get coordinates for start and end locations
      let startCoords, endCoords;
      
      // Handle start location
      if (startLocation === 'Current Location' && currentLocation) {
        startCoords = { lat: currentLocation.latitude, lng: currentLocation.longitude };
      } else {
        startCoords = getLocationCoordinates(startLocation);
      }
      
      // Handle end location
      endCoords = getLocationCoordinates(endLocation);
      
      // Fallback to Mumbai center if no specific location found
      if (!startCoords) {
        startCoords = { lat: 19.0760, lng: 72.8777 }; // Mumbai center
        console.log(`📍 Using Mumbai center as start location: ${startLocation}`);
      }
      
      if (!endCoords) {
        endCoords = { lat: 19.0760, lng: 72.8777 }; // Mumbai center
        console.log(`📍 Using Mumbai center as end location: ${endLocation}`);
        
        // Show helpful message but still proceed
        const availableLocations = [
          'Mumbai Airport', 'Gateway of India', 'Marine Drive', 'IIT Bombay',
          'Phoenix Mills', 'Bandra Station', 'Andheri', 'BKC', 'Juhu Beach',
          'Powai Lake', 'Taj Hotel', 'Apollo Hospital', 'Thane', 'Navi Mumbai'
        ].join(', ');
        
        alert(`Could not find "${endLocation}". Using Mumbai center instead.\n\nFor better results, try these popular locations:\n${availableLocations}\n\nOr use shorter names like: Airport, Gateway, IIT, Phoenix, Bandra, Andheri, etc.`);
      }
      
      const route = await calculateRouteWithAvoidance(
        startCoords.lat, 
        startCoords.lng, 
        endCoords.lat, 
        endCoords.lng
      );
      
      if (route) {
        console.log('✅ Route planning completed successfully:', route);
        // Close the modal after successful route planning
        setRoutePlanning(false);
      } else {
        console.log('❌ Route planning failed');
        alert('Failed to plan route. Please try again.');
      }
    } catch (error) {
      console.error('❌ Error planning route:', error);
      alert('Failed to plan route. Please try again.');
    }
  };

  const getLocationCoordinates = (locationName) => {
    // Popular Mumbai locations with coordinates
    const mumbaiLocations = {
      // Airports
      'mumbai airport': { lat: 19.0896, lng: 72.8656 },
      'csmia': { lat: 19.0896, lng: 72.8656 },
      'airport': { lat: 19.0896, lng: 72.8656 },
      'chhatrapati shivaji maharaj international airport': { lat: 19.0896, lng: 72.8656 },
      
      // Landmarks
      'gateway of india': { lat: 18.9220, lng: 72.8347 },
      'gateway': { lat: 18.9220, lng: 72.8347 },
      'marine drive': { lat: 18.9440, lng: 72.8230 },
      'juhu beach': { lat: 19.1077, lng: 72.8263 },
      'juhu': { lat: 19.1077, lng: 72.8263 },
      'powai lake': { lat: 19.1176, lng: 72.9060 },
      'powai': { lat: 19.1176, lng: 72.9060 },
      
      // Business Districts
      'bandra kurla complex': { lat: 19.0662, lng: 72.8646 },
      'bkc': { lat: 19.0662, lng: 72.8646 },
      'bandra kurla': { lat: 19.0662, lng: 72.8646 },
      
      // Railway Stations
      'andheri station': { lat: 19.1136, lng: 72.8697 },
      'andheri': { lat: 19.1136, lng: 72.8697 },
      'bandra station': { lat: 19.0544, lng: 72.8406 },
      'bandra': { lat: 19.0544, lng: 72.8406 },
      'churchgate station': { lat: 18.9339, lng: 72.8258 },
      'churchgate': { lat: 18.9339, lng: 72.8258 },
      'cst station': { lat: 18.9398, lng: 72.8354 },
      'cst': { lat: 18.9398, lng: 72.8354 },
      'mumbai central': { lat: 18.9700, lng: 72.8200 },
      'central': { lat: 18.9700, lng: 72.8200 },
      
      // Shopping Malls
      'phoenix mills': { lat: 19.0200, lng: 72.8300 },
      'phoenix': { lat: 19.0200, lng: 72.8300 },
      'inorbit mall': { lat: 19.0400, lng: 72.8600 },
      'inorbit': { lat: 19.0400, lng: 72.8600 },
      'oberoi mall': { lat: 19.0700, lng: 72.8800 },
      'oberoi': { lat: 19.0700, lng: 72.8800 },
      'r city mall': { lat: 19.0500, lng: 72.8500 },
      'r city': { lat: 19.0500, lng: 72.8500 },
      'infiniti mall': { lat: 19.0600, lng: 72.8600 },
      'infiniti': { lat: 19.0600, lng: 72.8600 },
      'crossroads mall': { lat: 19.1000, lng: 72.9100 },
      'crossroads': { lat: 19.1000, lng: 72.9100 },
      
      // Educational Institutions
      'iit bombay': { lat: 19.1339, lng: 72.9137 },
      'iit': { lat: 19.1339, lng: 72.9137 },
      'mumbai university': { lat: 19.0200, lng: 72.8500 },
      'university': { lat: 19.0200, lng: 72.8500 },
      'tiss mumbai': { lat: 19.0500, lng: 72.8100 },
      'tiss': { lat: 19.0500, lng: 72.8100 },
      'sp jain institute': { lat: 19.0500, lng: 72.8200 },
      'sp jain': { lat: 19.0500, lng: 72.8200 },
      
      // Hospitals
      'nanavati hospital': { lat: 19.0600, lng: 72.8400 },
      'nanavati': { lat: 19.0600, lng: 72.8400 },
      'apollo hospital': { lat: 19.0900, lng: 72.8700 },
      'apollo': { lat: 19.0900, lng: 72.8700 },
      'fortis hospital': { lat: 19.0800, lng: 72.8600 },
      'fortis': { lat: 19.0800, lng: 72.8600 },
      'wockhardt hospital': { lat: 19.0700, lng: 72.8500 },
      'wockhardt': { lat: 19.0700, lng: 72.8500 },
      
      // Hotels
      'taj hotel': { lat: 18.9200, lng: 72.8300 },
      'taj': { lat: 18.9200, lng: 72.8300 },
      'leela hotel': { lat: 19.1000, lng: 72.8500 },
      'leela': { lat: 19.1000, lng: 72.8500 },
      'four seasons hotel': { lat: 19.1000, lng: 72.8300 },
      'four seasons': { lat: 19.1000, lng: 72.8300 },
      'st regis hotel': { lat: 19.1000, lng: 72.8400 },
      'st regis': { lat: 19.1000, lng: 72.8400 },
      
      // Areas/Neighborhoods
      'goregaon': { lat: 19.1500, lng: 72.8500 },
      'malad': { lat: 19.1900, lng: 72.8500 },
      'borivali': { lat: 19.2300, lng: 72.8600 },
      'dadar': { lat: 19.0200, lng: 72.8500 },
      'santacruz': { lat: 19.0800, lng: 72.8400 },
      'vile parle': { lat: 19.1000, lng: 72.8500 },
      'kurla': { lat: 19.0700, lng: 72.8900 },
      'ghatkopar': { lat: 19.0800, lng: 72.9100 },
      'chembur': { lat: 19.0500, lng: 72.9000 },
      'thane': { lat: 19.2183, lng: 72.9781 },
      'navi mumbai': { lat: 19.0330, lng: 73.0297 },
      
      // Default Mumbai center
      'mumbai': { lat: 19.0760, lng: 72.8777 },
      'mumbai center': { lat: 19.0760, lng: 72.8777 },
      'bombay': { lat: 19.0760, lng: 72.8777 }
    };
    
    const normalizedLocation = locationName.toLowerCase().trim();
    
    // Try exact match first
    if (mumbaiLocations[normalizedLocation]) {
      return mumbaiLocations[normalizedLocation];
    }
    
    // Try partial matching for more flexibility
    for (const [key, coords] of Object.entries(mumbaiLocations)) {
      if (key.includes(normalizedLocation) || normalizedLocation.includes(key)) {
        console.log(`📍 Location matched: "${locationName}" -> "${key}"`);
        return coords;
      }
    }
    
    // If no match found, return null
    console.log(`❌ No coordinates found for: "${locationName}"`);
    return null;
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


  const HeatmapTab = () => {
    // Test if JavaScript is working
    console.log('🗺️ HeatmapTab component rendered');
    
    return (
    <div className="heatmap">
      <div className="heatmap-header">
          <h2>🏙️ Crime Heatmap</h2>
          <p>Interactive crime data visualization powered by HERE Maps</p>
        <div className="heatmap-controls">
            <button className="btn btn-primary" onClick={() => {
              console.log('🗺️ Load Nearby Heatmap button clicked!');
              loadHeatmapData();
            }}>
              🗺️ Load Nearby Heatmap
          </button>
            {mumbaiHeatmapData && (
          <span className="heatmap-info">
                {mumbaiHeatmapData.heatmapData.length} crime zones, {mumbaiHeatmapData.crimeStats.totalCrimes} total crimes
          </span>
            )}
        </div>
      </div>

      {mumbaiHeatmapData ? (
        <div className="mumbai-heatmap-content">
          {/* Statistics Cards */}
          <div className="mumbai-stats-grid">
            <div className="stat-card">
              <div className="stat-number">{mumbaiHeatmapData.crimeStats.totalCrimes}</div>
              <div className="stat-label">Total Crimes</div>
        </div>
            <div className="stat-card">
              <div className="stat-number">{mumbaiHeatmapData.crimeStats.criticalCrimes}</div>
              <div className="stat-label">Critical</div>
            </div>
            <div className="stat-card">
              <div className="stat-number">{mumbaiHeatmapData.crimeStats.highCrimes}</div>
              <div className="stat-label">High Severity</div>
            </div>
            <div className="stat-card">
              <div className="stat-number">{mumbaiHeatmapData.crimeStats.mediumCrimes}</div>
              <div className="stat-label">Medium</div>
            </div>
            <div className="stat-card">
              <div className="stat-number">{mumbaiHeatmapData.crimeStats.lowCrimes}</div>
              <div className="stat-label">Low Severity</div>
            </div>
            <div className="stat-card">
              <div className="stat-number">{Math.round(mumbaiHeatmapData.crimeStats.avgSafetyScore)}</div>
              <div className="stat-label">Avg Safety Score</div>
            </div>
          </div>

          {/* HERE Maps Heatmap */}
          <div className="mumbai-heatmap-map">
            <h3>Interactive Crime Map</h3>
          <div className="heatmap-legend">
              <div className="legend-item">
                     <div className="legend-color safe"></div>
                     <span>Safe (0-1 crimes)</span>
                   </div>
                   <div className="legend-item">
                     <div className="legend-color low"></div>
                     <span>Low Risk (2-3 crimes)</span>
              </div>
              <div className="legend-item">
                <div className="legend-color medium"></div>
                     <span>Medium Risk (4-6 crimes)</span>
              </div>
              <div className="legend-item">
                     <div className="legend-color high"></div>
                     <span>High Risk (7-10 crimes)</span>
              </div>
                   <div className="legend-item">
                     <div className="legend-color critical"></div>
                     <span>Critical (10+ crimes)</span>
            </div>
          </div>

            <div className="here-map-container">
              <div id="mumbai-crime-map" className="crime-map" style={{width: '100%', height: '500px', border: '2px solid #ccc'}}>
                <div className="map-loading">
                  <div className="loading-spinner"></div>
                  <p>Loading Mumbai Crime Map...</p>
                </div>
              </div>
          </div>

            <div className="map-controls">
                 <button className="btn btn-secondary" onClick={() => {
                   console.log('🗺️ Initialize Map button clicked!');
                   initializeLeafletMap();
                 }}>
                   🗺️ Initialize Map
                 </button>
              <button className="btn btn-secondary" onClick={() => {
                console.log('📍 Update Crime Markers button clicked!');
                updateMapMarkers();
              }}>
                📍 Update Crime Markers
              </button>
              <button className="btn btn-primary" onClick={() => {
                console.log('🔄 Refresh Data button clicked!');
                loadHeatmapData();
              }}>
                🔄 Refresh Data
              </button>
              
              <button className="btn btn-success" onClick={startRoutePlanning}>
                🛣️ Plan Safe Route
              </button>
              
              
              </div>
              </div>

          {/* Route Planning Modal */}
          {routePlanning && (
            <div className="route-planning-modal">
              <div className="route-planning-content">
                <h3>🛣️ Plan Safe Route</h3>
                <p>Get route suggestions that avoid crime-prone areas</p>
                
                <div className="route-inputs">
                  <div className="input-group">
                    <label>Start Location:</label>
                    <input
                      key="start-location-input"
                      type="text"
                      value={startLocation}
                      onChange={(e) => setStartLocation(e.target.value)}
                      placeholder="Enter start address or use current location"
                      autoComplete="off"
                    />
                    <button 
                      className="btn btn-sm btn-outline"
                      onClick={() => setStartLocation('Current Location')}
                    >
                      📍 Use Current
                    </button>
              </div>
                  
                  <div className="input-group">
                    <label>End Location:</label>
                    <input
                      key="end-location-input"
                      type="text"
                      value={endLocation}
                      onChange={(e) => setEndLocation(e.target.value)}
                      placeholder="e.g., Mumbai Airport, Gateway of India, IIT Bombay"
                      autoComplete="off"
                    />
                    <div className="location-suggestions">
                      <small>💡 Try: Mumbai Airport, Gateway of India, Marine Drive, IIT Bombay, Phoenix Mills, Bandra Station</small>
              </div>
            </div>
          </div>
                
                <div className="route-actions">
          <button 
            className="btn btn-primary" 
                    onClick={planRoute}
                    disabled={routeLoading}
          >
                    {routeLoading ? '🔄 Planning...' : '🗺️ Plan Route'}
                  </button>
                  <button className="btn btn-secondary" onClick={cancelRoutePlanning}>
                    Cancel
          </button>
                </div>
              </div>
        </div>
      )}

          {/* Route Suggestions */}
                 {suggestedRoute && (
                   <div className="route-suggestions">
                     <div className="route-suggestions-header">
                       <h3>🛣️ Route Suggestions</h3>
                       <div className="route-actions">
          <button 
                           className="btn btn-sm btn-primary" 
                           onClick={() => {
                             console.log('🗺️ Show on Map button clicked');
                             displayRouteOnMap();
                           }}
                           disabled={!routePolyline || !routeMarkers}
                         >
                           🗺️ Show on Map
          </button>
                         
          <button 
                           className="btn btn-sm btn-info" 
                           onClick={() => {
                             console.log('🗺️ Opening HERE Map for route display');
                             if (routeMarkers && routeMarkers.length >= 2) {
                               const startLat = routeMarkers[0].lat;
                               const startLng = routeMarkers[0].lng;
                               const endLat = routeMarkers[1].lat;
                               const endLng = routeMarkers[1].lng;
                               // Use HERE Maps routing URL with proper format
                               const hereMapUrl = `https://wego.here.com/directions/mix/${startLat},${startLng}/${endLat},${endLng}`;
                               window.open(hereMapUrl, '_blank');
                             }
                           }}
                         >
                           🗺️ Open HERE Map
          </button>
                         
        </div>
      </div>


              <div className="route-summary">
                <div className="route-stat">
                  <span className="stat-label">Distance:</span>
                  <span className="stat-value">{(suggestedRoute.distance / 1000).toFixed(2)} km</span>
                </div>
                <div className="route-stat">
                  <span className="stat-label">Duration:</span>
                  <span className="stat-value">{Math.round(suggestedRoute.duration / 60)} min</span>
          </div>
                <div className="route-stat">
                  <span className="stat-label">Safety Score:</span>
                  <span className={`stat-value safety-score ${suggestedRoute.safetyScore >= 70 ? 'safe' : suggestedRoute.safetyScore >= 50 ? 'medium' : 'high-risk'}`}>
                    {suggestedRoute.safetyScore}/100
                  </span>
                </div>
              </div>
              
              {suggestedRoute.avoidanceSuggestions && suggestedRoute.avoidanceSuggestions.length > 0 && (
                <div className="avoidance-suggestions">
                  <h4>⚠️ Safety Recommendations:</h4>
                  {suggestedRoute.avoidanceSuggestions.map((suggestion, index) => (
                    <div key={index} className={`suggestion ${suggestion.type}`}>
                      <div className="suggestion-message">{suggestion.message}</div>
                      <div className="suggestion-recommendation">{suggestion.recommendation}</div>
            </div>
                  ))}
          </div>
        )}

              {suggestedRoute.alternatives && suggestedRoute.alternatives.length > 0 && (
                <div className="alternative-routes">
                  <h4>🔄 Alternative Routes:</h4>
                  {suggestedRoute.alternatives.map((alt, index) => (
                    <div key={index} className="alternative-route">
                      <div className="alt-description">{alt.description}</div>
                      <div className="alt-safety">Safety Score: {alt.safetyScore}/100</div>
                    </div>
                  ))}
                </div>
            )}
          </div>
        )}

          {/* Area Statistics */}
          <div className="mumbai-area-stats">
            <h3>Area-wise Statistics</h3>
            <div className="area-stats-grid">
              {mumbaiHeatmapData.areaStats.slice(0, 8).map((area, index) => {
                const safetyClass = area.avg_safety_score >= 80 ? 'safe' : 
                                   area.avg_safety_score >= 60 ? 'moderate' : 'risky';
                
                return (
                  <div key={index} className="area-card">
                    <div className="area-name">{area.area}</div>
                    <div className="area-metrics">
                      <div className="metric">
                        <span className="metric-label">Total Crimes:</span>
                        <span className="metric-value">{area.total_crimes}</span>
              </div>
                      <div className="metric">
                        <span className="metric-label">Safety Score:</span>
                        <span className="metric-value">{Math.round(area.avg_safety_score)}</span>
              </div>
                    </div>
                    <div className={`safety-score ${safetyClass}`}>
                      {safetyClass.toUpperCase()} RISK
      </div>
    </div>
  );
              })}
            </div>
          </div>

          {/* Crime Type Breakdown */}
          <div className="mumbai-crime-breakdown">
            <h3>Crime Type Breakdown</h3>
            <div className="crime-types-grid">
              {mumbaiHeatmapData.crimeTypes.map((crime, index) => (
                <div key={index} className="crime-type-card">
                  <div className="crime-type-name">{crime.crime_type.replace('_', ' ')}</div>
                  <div className="crime-type-count">{crime.count}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="no-data">
          <div className="no-data-icon">🏙️</div>
          <h3>No Heatmap Data</h3>
          <p>Click "Load Nearby Heatmap" to view crime data for your area</p>
        </div>
      )}

      {/* Push Notification Status Section */}
      <div className="notification-status">
        <h3>🔔 Push Notification Settings</h3>
        <div className="notification-info">
          <div className="status-indicator">
            <span className={`status-dot ${Notification.permission === 'granted' ? 'enabled' : 'disabled'}`}></span>
            <span className="status-text">
              {Notification.permission === 'granted' ? 'Notifications Enabled' : 
               Notification.permission === 'denied' ? 'Notifications Blocked' : 
               'Notifications Not Enabled'}
            </span>
          </div>
          {Notification.permission !== 'granted' && (
            <button 
              className="btn btn-primary"
              onClick={() => {
                Notification.requestPermission().then(permission => {
                  if (permission === 'granted') {
                    new Notification('SafeHER Notifications', {
                      body: 'You will now receive danger zone alerts!',
                      icon: '/favicon.ico'
                    });
                    // Force re-render to update status
                    window.location.reload();
                  } else {
                    alert('Notifications were blocked. Please enable them in your browser settings.');
                  }
                });
              }}
            >
              Enable Notifications
            </button>
          )}
        </div>
        <div className="notification-description">
          <p>Get real-time alerts when you're near high-crime areas based on our crime heatmap data.</p>
        </div>
      </div>

      {/* Danger Zone Alerts Section */}
      {dangerZoneAlerts.length > 0 && (
        <div className="danger-zone-alerts">
          <h3>🚨 Recent Danger Zone Alerts</h3>
          <div className="alerts-list">
            {dangerZoneAlerts.slice(0, 5).map((alert, index) => (
              <div key={alert.details?.zoneId || index} className={`alert-card ${alert.details?.severity || 'medium'}`}>
                <div className="alert-header">
                  <span className="alert-icon">
                    {alert.details?.severity === 'critical' ? '🚨' : 
                     alert.details?.severity === 'high' ? '⚠️' : '⚠️'}
                  </span>
                  <span className="alert-severity">
                    {alert.details?.severity?.toUpperCase() || 'MEDIUM'} RISK
                  </span>
                  <span className="alert-time">
                    {new Date(alert.timestamp).toLocaleTimeString()}
                  </span>
                </div>
                <div className="alert-message">{alert.message}</div>
                {alert.details?.description && (
                  <div className="alert-details">{alert.details.description}</div>
                )}
                {alert.details?.distance && (
                  <div className="alert-distance">
                    Distance: {alert.details.distance}m
                  </div>
                )}
              </div>
            ))}
          </div>
          <div className="alert-actions">
            <button 
              className="btn btn-secondary"
              onClick={() => setDangerZoneAlerts([])}
            >
              Clear All Alerts
            </button>
            <button 
              className="btn btn-primary"
              onClick={() => {
                // Test notification permission
                if (Notification.permission === 'granted') {
                  new Notification('Test Notification', {
                    body: 'This is a test notification to verify push notifications are working!',
                    icon: '/favicon.ico'
                  });
                } else if (Notification.permission !== 'denied') {
                  Notification.requestPermission().then(permission => {
                    if (permission === 'granted') {
                      new Notification('Test Notification', {
                        body: 'Push notifications are now enabled!',
                        icon: '/favicon.ico'
                      });
                    }
                  });
                }
              }}
            >
              Test Push Notification
            </button>
            
            <button 
              className="btn btn-warning"
              onClick={() => {
                // Simulate being in a high-crime area (Dharavi Slums)
                const testLocation = {
                  latitude: 19.03,
                  longitude: 72.85,
                  area: 'Dharavi Slums'
                };
                
                console.log('🧪 Testing danger zone notification for:', testLocation);
                
                // Simulate a danger zone alert
                const mockAlert = {
                  id: Date.now(),
                  zoneId: 'test-zone-1',
                  zoneName: 'Dharavi Slums',
                  zoneType: 'high_crime_area',
                  severity: 'critical',
                  distance: 50,
                  description: 'High crime area detected - multiple incidents reported',
                  latitude: 19.03,
                  longitude: 72.85,
                  safetyScore: 0,
                  dominantCrimeType: 'Theft',
                  source: 'test',
                  timestamp: new Date()
                };
                
                // Add to alerts state
                setDangerZoneAlerts(prev => [mockAlert, ...prev.slice(0, 9)]);
                
                // Show browser notification
                if (Notification.permission === 'granted') {
                  new Notification('🚨 CRITICAL DANGER ZONE', {
                    body: `You are near a critical risk area: ${mockAlert.zoneName}. Stay alert and consider alternative routes.`,
                    icon: '/favicon.ico',
                    tag: 'danger-zone-test'
                  });
                }
                
                alert(`🧪 Test Alert: Simulated entering ${mockAlert.zoneName} (Critical Risk Area)\n\nThis would normally trigger when you're within 200m of a high-crime zone.`);
              }}
            >
              🧪 Test Critical Alert
            </button>
            
            <button 
              className="btn btn-info"
              onClick={() => {
                // Simulate being in a medium-risk area (Parel)
                const testLocation = {
                  latitude: 19.01,
                  longitude: 72.84,
                  area: 'Parel'
                };
                
                console.log('🧪 Testing medium risk notification for:', testLocation);
                
                // Simulate a medium risk alert
                const mockAlert = {
                  id: Date.now(),
                  zoneId: 'test-zone-2',
                  zoneName: 'Parel',
                  zoneType: 'medium_crime_area',
                  severity: 'medium',
                  distance: 150,
                  description: 'Medium risk area - exercise caution',
                  latitude: 19.01,
                  longitude: 72.84,
                  safetyScore: 25,
                  dominantCrimeType: 'Robbery',
                  source: 'test',
                  timestamp: new Date()
                };
                
                // Add to alerts state
                setDangerZoneAlerts(prev => [mockAlert, ...prev.slice(0, 9)]);
                
                // Show browser notification
                if (Notification.permission === 'granted') {
                  new Notification('⚠️ MEDIUM RISK AREA', {
                    body: `Medium risk area detected: ${mockAlert.zoneName}. Stay aware of your surroundings.`,
                    icon: '/favicon.ico',
                    tag: 'medium-risk-test'
                  });
                }
                
                alert(`🧪 Test Alert: Simulated entering ${mockAlert.zoneName} (Medium Risk Area)\n\nThis would normally trigger when you're within 200m of a medium-risk zone.`);
              }}
            >
              🧪 Test Medium Alert
            </button>
            
            <button 
              className="btn btn-danger"
              onClick={async () => {
                // Simulate current location being in Dharavi Slums (Critical Risk)
                const dangerZoneLocation = {
                  latitude: 19.03,
                  longitude: 72.85,
                  area: 'Dharavi Slums'
                };
                
                console.log('🚨 Simulating current location in danger zone:', dangerZoneLocation);
                
                try {
                  // Update current location to danger zone
                  setCurrentLocation(dangerZoneLocation);
                  
                  // Simulate location update to server (this would normally trigger danger zone detection)
                  const response = await fetch('/api/location/update', {
                    method: 'POST',
                    headers: {
                      'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({
                      userId: user.id,
                      latitude: dangerZoneLocation.latitude,
                      longitude: dangerZoneLocation.longitude,
                      timestamp: new Date().toISOString()
                    })
                  });
                  
                  if (response.ok) {
                    const data = await response.json();
                    console.log('📍 Location updated to danger zone:', data);
                    
                    // Check if server detected danger zones
                    if (data.dangerZoneAlerts && data.dangerZoneAlerts.length > 0) {
                      console.log('🚨 Server detected danger zones:', data.dangerZoneAlerts);
                      
                      // Add server-detected alerts to state
                      setDangerZoneAlerts(prev => [
                        ...data.dangerZoneAlerts.map(alert => ({
                          ...alert,
                          id: Date.now() + Math.random(),
                          timestamp: new Date()
                        })),
                        ...prev.slice(0, 5) // Keep only 10 total alerts
                      ]);
                      
                      // Show browser notifications for each alert
                      data.dangerZoneAlerts.forEach(alert => {
                        if (Notification.permission === 'granted') {
                          let title, body;
                          switch (alert.severity) {
                            case 'critical':
                              title = '🚨 CRITICAL DANGER ZONE';
                              body = `You are near a critical risk area: ${alert.zoneName}. Stay alert and consider alternative routes.`;
                              break;
                            case 'high':
                              title = '⚠️ HIGH RISK AREA';
                              body = `High crime area detected: ${alert.zoneName}. Exercise caution.`;
                              break;
                            case 'medium':
                              title = '⚠️ MEDIUM RISK AREA';
                              body = `Medium risk area: ${alert.zoneName}. Stay aware of your surroundings.`;
                              break;
                            default:
                              title = '⚠️ DANGER ZONE ALERT';
                              body = `You are near a danger zone: ${alert.zoneName}.`;
                          }
                          
                          new Notification(title, {
                            body: body,
                            icon: '/favicon.ico',
                            tag: `danger-zone-${alert.zoneId}`
                          });
                        }
                      });
                      
                      alert(`🚨 DANGER ZONE DETECTED!\n\nYour current location (${dangerZoneLocation.area}) is in a high-crime area.\n\nServer detected ${data.dangerZoneAlerts.length} danger zone(s).\n\nCheck the alerts section below for details.`);
                    } else {
                      // Fallback: create a mock alert if server doesn't detect it
                      const mockAlert = {
                        id: Date.now(),
                        zoneId: 'dharavi-slums',
                        zoneName: 'Dharavi Slums',
                        zoneType: 'high_crime_area',
                        severity: 'critical',
                        distance: 0,
                        description: 'You are currently in a critical risk area - multiple incidents reported',
                        latitude: dangerZoneLocation.latitude,
                        longitude: dangerZoneLocation.longitude,
                        safetyScore: 0,
                        dominantCrimeType: 'Theft',
                        source: 'current_location',
                        timestamp: new Date()
                      };
                      
                      setDangerZoneAlerts(prev => [mockAlert, ...prev.slice(0, 9)]);
                      
                      if (Notification.permission === 'granted') {
                        new Notification('🚨 CRITICAL DANGER ZONE', {
                          body: `You are currently in a critical risk area: ${mockAlert.zoneName}. Stay alert and consider leaving the area.`,
                          icon: '/favicon.ico',
                          tag: 'current-location-danger'
                        });
                      }
                      
                      alert(`🚨 CURRENT LOCATION DANGER ZONE!\n\nYour location has been set to ${dangerZoneLocation.area} (Critical Risk Area).\n\nThis simulates being in a real high-crime zone.`);
                    }
                  } else {
                    console.error('Failed to update location:', response.statusText);
                    alert('Failed to update location to danger zone. Please try again.');
                  }
                } catch (error) {
                  console.error('Error updating location to danger zone:', error);
                  alert('Error simulating danger zone location. Please check console for details.');
                }
              }}
            >
              🚨 Set Current Location to Danger Zone
            </button>
            
            <button 
              className="btn btn-success"
              onClick={async () => {
                // Reset current location to a safe area (Marine Drive)
                const safeLocation = {
                  latitude: 18.94,
                  longitude: 72.82,
                  area: 'Marine Drive (Safe Area)'
                };
                
                console.log('✅ Resetting current location to safe area:', safeLocation);
                
                try {
                  // Update current location to safe area
                  setCurrentLocation(safeLocation);
                  
                  // Update location on server
                  const response = await fetch('/api/location/update', {
                    method: 'POST',
                    headers: {
                      'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({
                      userId: user.id,
                      latitude: safeLocation.latitude,
                      longitude: safeLocation.longitude,
                      timestamp: new Date().toISOString()
                    })
                  });
                  
                  if (response.ok) {
                    const data = await response.json();
                    console.log('📍 Location updated to safe area:', data);
                    
                    if (Notification.permission === 'granted') {
                      new Notification('✅ SAFE AREA', {
                        body: `You are now in a safe area: ${safeLocation.area}. No danger zones detected.`,
                        icon: '/favicon.ico',
                        tag: 'safe-area'
                      });
                    }
                    
                    alert(`✅ LOCATION RESET TO SAFE AREA!\n\nYour location has been set to ${safeLocation.area}.\n\nThis is a low-crime, safe area with no danger zones.`);
                  } else {
                    console.error('Failed to update location:', response.statusText);
                    alert('Failed to reset location to safe area. Please try again.');
                  }
                } catch (error) {
                  console.error('Error resetting location to safe area:', error);
                  alert('Error resetting location. Please check console for details.');
                }
              }}
            >
              ✅ Reset to Safe Location
            </button>
          </div>
        </div>
      )}
    </div>
  );
  };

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
      {/* Banner Notification */}
      {bannerNotification && (
        <div className={`banner-notification ${bannerNotification.type}`}>
          <div className="banner-content">
            <div className="banner-icon">
              {bannerNotification.type === 'critical' ? '🚨' : 
               bannerNotification.type === 'high' ? '⚠️' : '⚠️'}
            </div>
            <div className="banner-text">
              <div className="banner-title">{bannerNotification.title}</div>
              <div className="banner-message">{bannerNotification.message}</div>
              {bannerNotification.distance && (
                <div className="banner-distance">Distance: {bannerNotification.distance}m</div>
              )}
            </div>
            <button 
              className="banner-close"
              onClick={() => setBannerNotification(null)}
            >
              ✕
            </button>
          </div>
        </div>
      )}
      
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
