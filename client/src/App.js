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
  const [activeTab, setActiveTab] = useState('dashboard');
  const [socket, setSocket] = useState(null);

  useEffect(() => {
    // Initialize socket connection
    const newSocket = io('http://localhost:5000');
    setSocket(newSocket);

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
      const response = await axios.post(`${API_BASE_URL}/emergency/sos`, {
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
        {activeTab === 'emergency' && <EmergencyTab />}
      </main>
    </div>
  );
}

export default App;
