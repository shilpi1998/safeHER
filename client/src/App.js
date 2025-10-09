import React, { useState, useEffect } from 'react';
import axios from 'axios';
import io from 'socket.io-client';
import './App.css';

const API_BASE_URL = 'http://localhost:5000/api';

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
  const [liveSharingDuration, setLiveSharingDuration] = useState(3600000); // 1 hour default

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
    // Check if user is logged in (demo mode)
    const demoUser = {
      id: 'demo-user-1',
      name: 'Demo User',
      email: 'demo@example.com',
      phone: '+1234567890'
    };
    setUser(demoUser);
    setIsLoggedIn(true);
    
    // Check live sharing status after user is set
    setTimeout(() => {
      checkLiveSharingStatus();
    }, 1000);
  }, []);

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
    } catch (error) {
      console.error('Error updating location:', error);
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
      
      const response = await axios.post(`${API_BASE_URL}/live-location/start`, {
        userId: user.id,
        duration: liveSharingDuration
      });
      
      if (response.data.success) {
        setIsLiveSharing(true);
        setLiveSharingSession(response.data.session);
        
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

  const DashboardTab = () => (
    <div className="dashboard">
      <div className="status-cards">
        <div className="status-card">
          <h3>Location Status</h3>
          <p>{currentLocation ? '📍 Located' : '❌ No Location'}</p>
          <p>{isTracking ? '🟢 Tracking Active' : '🔴 Tracking Off'}</p>
        </div>
        
        <div className="status-card">
          <h3>Safety Status</h3>
          <p>{nearbyDangerZones.length > 0 ? '⚠️ Danger Nearby' : '✅ Safe Area'}</p>
          <p>Emergency Contacts: 3</p>
        </div>
        
        <div className="status-card">
          <h3>Live Location Sharing</h3>
          <p>{isLiveSharing ? '📍 Sharing Active' : '🔴 Sharing Off'}</p>
          {isLiveSharing && liveSharingSession && (
            <p>Expires: {new Date(liveSharingSession.endTime).toLocaleTimeString()}</p>
          )}
        </div>
      </div>

      <div className="action-buttons">
        <button 
          className={`btn ${isTracking ? 'btn-danger' : 'btn-success'}`}
          onClick={isTracking ? stopTracking : startTracking}
        >
          {isTracking ? '🛑 Stop Tracking' : '📍 Start Tracking'}
        </button>
        
        <button className="btn btn-primary" onClick={getCurrentLocation}>
          📍 Get Location
        </button>
        
        <button className="btn btn-warning" onClick={createGeofence}>
          🚧 Create Geofence
        </button>
        
        <button className="btn btn-danger sos-btn" onClick={triggerSOS}>
          🆘 SOS ALERT
        </button>
      </div>
      
      <div className="live-sharing-section">
        <h3>📍 Live Location Sharing</h3>
        <p>Share your real-time location with emergency contacts</p>
        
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
      <h2>Geofencing</h2>
      <button className="btn btn-primary" onClick={loadGeofences}>
        Load My Geofences
      </button>
      
      <div className="geofence-list">
        {geofences.map(geofence => (
          <div key={geofence.id} className="geofence-item">
            <h3>{geofence.name}</h3>
            <p>Type: {geofence.type}</p>
            <p>Radius: {geofence.radius}m</p>
            <p>Status: {geofence.isActive ? 'Active' : 'Inactive'}</p>
          </div>
        ))}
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

  const HereApiTab = () => (
    <div className="here-api">
      <div className="here-header">
        <h2>🗺️ HERE API Integration</h2>
        <p>Professional location services powered by HERE APIs</p>
        {hereLoading && <div className="loading">Loading HERE API data...</div>}
      </div>

      {/* Location Context */}
      {currentLocation && (
        <div className="location-context">
          <h3>📍 Current Location</h3>
          <p>Lat: {currentLocation.latitude.toFixed(6)}</p>
          <p>Lng: {currentLocation.longitude.toFixed(6)}</p>
          <button 
            className="btn btn-primary" 
            onClick={() => loadAllHereData(currentLocation.latitude, currentLocation.longitude)}
            disabled={hereLoading}
          >
            🚀 Load All HERE Data
          </button>
        </div>
      )}

      {/* HERE API Controls */}
      <div className="here-controls">
        <h3>🔧 HERE API Controls</h3>
        <div className="control-grid">
          <button 
            className="btn btn-secondary" 
            onClick={() => currentLocation && getHereAddress(currentLocation.latitude, currentLocation.longitude)}
            disabled={hereLoading || !currentLocation}
          >
            🏠 Get Address
          </button>
          <button 
            className="btn btn-secondary" 
            onClick={() => currentLocation && searchNearbyPlaces(currentLocation.latitude, currentLocation.longitude)}
            disabled={hereLoading || !currentLocation}
          >
            🏥 Find Safety Places
          </button>
          <button 
            className="btn btn-secondary" 
            onClick={() => currentLocation && getTrafficConditions(currentLocation.latitude, currentLocation.longitude)}
            disabled={hereLoading || !currentLocation}
          >
            🚦 Check Traffic
          </button>
          <button 
            className="btn btn-secondary" 
            onClick={() => currentLocation && getWeatherConditions(currentLocation.latitude, currentLocation.longitude)}
            disabled={hereLoading || !currentLocation}
          >
            🌤️ Get Weather
          </button>
          <button 
            className="btn btn-secondary" 
            onClick={() => currentLocation && getMapImage(currentLocation.latitude, currentLocation.longitude)}
            disabled={hereLoading || !currentLocation}
          >
            🗺️ Generate Map
          </button>
        </div>
      </div>

      {/* HERE API Results */}
      <div className="here-results">
        {/* Address Results */}
        {hereAddress && (
          <div className="result-section">
            <h3>🏠 Address Information</h3>
            <div className="address-card">
              <p><strong>Formatted Address:</strong> {hereAddress.formattedAddress}</p>
              {hereAddress.street && <p><strong>Street:</strong> {hereAddress.street}</p>}
              {hereAddress.city && <p><strong>City:</strong> {hereAddress.city}</p>}
              {hereAddress.state && <p><strong>State:</strong> {hereAddress.state}</p>}
              {hereAddress.postalCode && <p><strong>Postal Code:</strong> {hereAddress.postalCode}</p>}
            </div>
          </div>
        )}

        {/* Nearby Places Results */}
        {nearbyPlaces.length > 0 && (
          <div className="result-section">
            <h3>🏥 Nearby Safety Places ({nearbyPlaces.length})</h3>
            <div className="places-grid">
              {nearbyPlaces.map((place, index) => (
                <div key={index} className="place-card">
                  <div className="place-icon">{place.icon}</div>
                  <div className="place-info">
                    <h4>{place.title}</h4>
                    <p>{place.address}</p>
                    <p><strong>Distance:</strong> {place.distance.toFixed(0)}m</p>
                    <p><strong>Category:</strong> {place.category}</p>
                    {place.phone && <p><strong>Phone:</strong> {place.phone}</p>}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Traffic Conditions */}
        {trafficConditions.length > 0 && (
          <div className="result-section">
            <h3>🚦 Traffic Conditions ({trafficConditions.length} incidents)</h3>
            <div className="traffic-grid">
              {trafficConditions.map((incident, index) => (
                <div key={index} className="traffic-card">
                  <div className="traffic-severity">{incident.severity}</div>
                  <div className="traffic-info">
                    <h4>{incident.type}</h4>
                    <p>{incident.description}</p>
                    <p><strong>Start:</strong> {new Date(incident.startTime).toLocaleString()}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Weather Conditions */}
        {weatherConditions && (
          <div className="result-section">
            <h3>🌤️ Weather Conditions</h3>
            <div className="weather-card">
              <div className="weather-main">
                <h4>{weatherConditions.weatherDescription}</h4>
                <p><strong>Temperature:</strong> {weatherConditions.temperature}°C</p>
                <p><strong>Humidity:</strong> {weatherConditions.humidity}%</p>
                <p><strong>Wind Speed:</strong> {weatherConditions.windSpeed} km/h</p>
                <p><strong>Visibility:</strong> {weatherConditions.visibility} m</p>
                <p><strong>Safety Level:</strong> 
                  <span className={`safety-level ${weatherConditions.safetyLevel}`}>
                    {weatherConditions.safetyLevel}
                  </span>
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Safe Route */}
        {safeRoute && (
          <div className="result-section">
            <h3>🛣️ Safe Route Information</h3>
            <div className="route-card">
              <p><strong>Distance:</strong> {(safeRoute.distance / 1000).toFixed(2)} km</p>
              <p><strong>Duration:</strong> {Math.round(safeRoute.duration / 60)} minutes</p>
              <p><strong>Safety Score:</strong> 
                <span className={`safety-score ${safeRoute.safetyScore > 80 ? 'high' : safeRoute.safetyScore > 60 ? 'medium' : 'low'}`}>
                  {safeRoute.safetyScore}/100
                </span>
              </p>
              <p><strong>Transport Mode:</strong> {safeRoute.transportMode}</p>
            </div>
          </div>
        )}

        {/* Map Image */}
        {mapImage && (
          <div className="result-section">
            <h3>🗺️ Map Visualization</h3>
            <div className="map-container">
              <img src={mapImage} alt="HERE Map" className="here-map-image" />
            </div>
          </div>
        )}

        {/* No Data Message */}
        {!hereAddress && nearbyPlaces.length === 0 && trafficConditions.length === 0 && !weatherConditions && !safeRoute && !mapImage && (
          <div className="no-data">
            <div className="no-data-icon">🗺️</div>
            <h3>No HERE API Data</h3>
            <p>Click "Load All HERE Data" to fetch comprehensive location information</p>
            {!currentLocation && (
              <p className="warning">⚠️ Enable location services first</p>
            )}
          </div>
        )}
      </div>
    </div>
  );

  const EmergencyTab = () => (
    <div className="emergency">
      <h2>Emergency Alerts</h2>
      
      <div className="emergency-alerts">
        {emergencyAlerts.map(alert => (
          <div key={alert.id} className="alert-item">
            <h3>🚨 {alert.type.toUpperCase()}</h3>
            <p>Status: {alert.status}</p>
            <p>Message: {alert.message}</p>
            <p>Time: {new Date(alert.timestamp).toLocaleString()}</p>
          </div>
        ))}
      </div>
    </div>
  );

  if (!isLoggedIn) {
    return (
      <div className="login-container">
        <div className="login-card">
          <h1>🛡️ Women Safety App</h1>
          <p>Your Safety, Our Priority</p>
          <button className="btn btn-primary" onClick={() => setIsLoggedIn(true)}>
            Demo Login
          </button>
          <p className="demo-note">This is a demo version for hackathon presentation</p>
        </div>
      </div>
    );
  }

  return (
    <div className="app">
      <header className="app-header">
        <h1>🛡️ Women Safety App</h1>
        <div className="user-info">
          <span>Welcome, {user.name}</span>
          <button className="btn btn-sm" onClick={() => setIsLoggedIn(false)}>
            Logout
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
          className={`tab-btn ${activeTab === 'here' ? 'active' : ''}`}
          onClick={() => setActiveTab('here')}
        >
          🗺️ HERE APIs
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
        {activeTab === 'here' && <HereApiTab />}
        {activeTab === 'emergency' && <EmergencyTab />}
      </main>
    </div>
  );
}

export default App;
