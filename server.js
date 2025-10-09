const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const http = require('http');
const socketIo = require('socket.io');
const { v4: uuidv4 } = require('uuid');
const twilio = require('twilio');
const axios = require('axios');
const Database = require('./database'); // Added SQLite database

// Load environment variables
dotenv.config();

// HERE API Configuration
const HERE_API_KEY = process.env.HERE_API_KEY || 'o3TzQ3NHmXLNvJZM1KxgKlesPuGBid-J0s_GF1oXmn8';
const HERE_BASE_URL = 'https://api.here.com';
const HERE_MAPS_BASE_URL = 'https://image.maps.ls.hereapi.com';
const HERE_ROUTING_BASE_URL = 'https://router.hereapi.com';

// Initialize database
const db = new Database();

// Initialize Twilio client
const twilioClient = twilio(
  process.env.TWILIO_ACCOUNT_SID || '',
  process.env.TWILIO_AUTH_TOKEN || ''
);

const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

// Middleware
app.use(cors());
app.use(express.json());

// Serve static files from React app build directory (only in production)
if (process.env.NODE_ENV === 'production') {
  app.use(express.static('client/build'));
}

// SMS notification function
const sendSMSToContacts = async (contacts, message, location, userName) => {
  // Filter out demo/default phone numbers
  const validContacts = contacts.filter(contact => {
    const phone = contact.phone.trim();
    // Skip demo phone numbers and invalid formats
    return phone && 
           phone !== '+1234567890' && 
           phone !== '+1234567891' && 
           phone !== '+1234567892' &&
           phone.length >= 10 &&
           !phone.startsWith('+123456789'); // Skip all demo numbers
  });

  if (validContacts.length === 0) {
    console.log(`⚠️ No valid phone numbers found for SMS notifications`);
    return [];
  }

  const smsPromises = validContacts.map(async (contact) => {
    try {
      // Create shorter SMS message for Twilio free account limits
      const shortMessage = message.length > 20 ? message.substring(0, 20) + '...' : message;
      let smsMessage = `🚨 EMERGENCY 🚨\n${userName} needs help!\nLocation: ${location.latitude.toFixed(3)}, ${location.longitude.toFixed(3)}\nTime: ${new Date().toLocaleTimeString()}\n-SafeHer`;
      
      // Ensure message is under 160 characters for single SMS segment
      if (smsMessage.length > 160) {
        smsMessage = `🚨 EMERGENCY 🚨\n${userName} needs help!\nLoc: ${location.latitude.toFixed(2)}, ${location.longitude.toFixed(2)}\nTime: ${new Date().toLocaleTimeString()}\n-SafeHer`;
      }
      
      console.log(`📱 SMS length: ${smsMessage.length} characters`);
      
      // In demo mode, just log the SMS
    //   if (process.env.NODE_ENV === 'development' || !process.env.TWILIO_ACCOUNT_SID) {
    //     console.log(`📱 SMS to ${contact.name} (${contact.phone}): ${smsMessage}`);
    //     return { success: true, contact: contact.name, phone: contact.phone };
    //   }
      
      // In production, send actual SMS
      const messageResult = await twilioClient.messages.create({
        body: smsMessage,
        from: process.env.TWILIO_PHONE_NUMBER || '+17073883747',
        to: contact.phone
      });
      
      console.log(`✅ SMS sent to ${contact.name} (${contact.phone}): ${messageResult.sid}`);
      return { success: true, contact: contact.name, phone: contact.phone, sid: messageResult.sid };
    } catch (error) {
      console.error(`❌ Failed to send SMS to ${contact.name} (${contact.phone}):`, error.message);
      return { success: false, contact: contact.name, phone: contact.phone, error: error.message };
    }
  });
  
  return Promise.all(smsPromises);
};

// Send geofence violation notifications
const sendGeofenceViolationNotifications = async (userId, userName, location, violationType, geofenceName) => {
  console.log(`\n🚨 GEOFENCE VIOLATION DETECTED 🚨`);
  console.log(`👤 User: ${userName} (ID: ${userId})`);
  console.log(`📍 Location: ${location.latitude.toFixed(6)}, ${location.longitude.toFixed(6)}`);
  console.log(`⚠️ Violation Type: ${violationType}`);
  console.log(`🏷️ Geofence: ${geofenceName}`);
  console.log(`⏰ Timestamp: ${new Date().toISOString()}`);
  
  try {
    // Get user's emergency contacts
    console.log(`📞 Fetching emergency contacts for user ${userId}...`);
    const emergencyContacts = await db.getEmergencyContacts(userId);
    console.log(`📞 Found ${emergencyContacts ? emergencyContacts.length : 0} emergency contacts`);
    
    if (emergencyContacts && emergencyContacts.length > 0) {
      emergencyContacts.forEach((contact, index) => {
        console.log(`📞 Contact ${index + 1}: ${contact.name} (${contact.phone})`);
      });
    }
    
    // Prepare notification message
    const violationMessage = violationType === 'unsafe_entry' 
      ? `⚠️ SAFETY ALERT ⚠️\n${userName} entered unsafe zone: ${geofenceName}\nLocation: ${location.latitude.toFixed(3)}, ${location.longitude.toFixed(3)}\nTime: ${new Date().toLocaleTimeString()}\n-SafeHer`
      : `⚠️ SAFETY ALERT ⚠️\n${userName} left safe zone: ${geofenceName}\nLocation: ${location.latitude.toFixed(3)}, ${location.longitude.toFixed(3)}\nTime: ${new Date().toLocaleTimeString()}\n-SafeHer`;

    console.log(`📝 SMS Message prepared (${violationMessage.length} characters):`);
    console.log(`📝 "${violationMessage}"`);

    // Send SMS to emergency contacts
    console.log(`📱 Sending SMS notifications to emergency contacts...`);
    const smsResults = await sendSMSToContacts(emergencyContacts, violationMessage, location, userName);
    
    // Log SMS results
    console.log(`📱 SMS Results Summary:`);
    const successfulSMS = smsResults.filter(r => r.success);
    const failedSMS = smsResults.filter(r => !r.success);
    console.log(`✅ Successful: ${successfulSMS.length}`);
    console.log(`❌ Failed: ${failedSMS.length}`);
    
    if (failedSMS.length > 0) {
      console.log(`❌ Failed SMS Details:`);
      failedSMS.forEach(sms => {
        console.log(`❌ ${sms.contact} (${sms.phone}): ${sms.error}`);
      });
    }
    
    // Log admin notification (in a real app, this would send to admin dashboard)
    console.log(`\n🔔 ADMIN NOTIFICATION:`);
    console.log(`🔔 User: ${userName} (${userId})`);
    console.log(`🔔 Action: ${violationType === 'unsafe_entry' ? 'entered unsafe zone' : 'left safe zone'}`);
    console.log(`🔔 Zone: ${geofenceName}`);
    console.log(`🔔 Location: ${location.latitude}, ${location.longitude}`);
    console.log(`🔔 SMS sent to ${successfulSMS.length} emergency contacts`);
    console.log(`🔔 Timestamp: ${new Date().toISOString()}`);
    
    // Emit real-time notification to admin dashboard
    console.log(`📡 Emitting real-time notification to admin dashboard...`);
    io.emit('geofenceViolation', {
      userId,
      userName,
      location,
      violationType,
      geofenceName,
      timestamp: new Date(),
      smsResults
    });
    console.log(`📡 Real-time notification emitted successfully`);
    
    console.log(`✅ Geofence violation notification process completed successfully\n`);
    return { success: true, smsResults };
  } catch (error) {
    console.error(`\n❌ ERROR in geofence violation notification process:`);
    console.error(`❌ User: ${userName} (${userId})`);
    console.error(`❌ Violation: ${violationType} - ${geofenceName}`);
    console.error(`❌ Error: ${error.message}`);
    console.error(`❌ Stack: ${error.stack}`);
    console.error(`❌ Timestamp: ${new Date().toISOString()}\n`);
    return { success: false, error: error.message };
  }
};

// Initialize database and demo data
async function initializeDatabase() {
  try {
    await db.init();
    
    // Add demo users to database
    const demoUsers = [
      {
        id: 'demo-user-1',
        name: 'Sarah Johnson',
        email: 'sarah@example.com',
        phone: '+1234567890'
      },
      {
        id: 'demo-user-2',
        name: 'Maria Garcia',
        email: 'maria@example.com',
        phone: '+1234567893'
      },
      {
        id: 'demo-user-3',
        name: 'Priya Patel',
        email: 'priya@example.com',
        phone: '+1234567896'
      }
    ];

    // Check if users already exist, if not add them
    for (const user of demoUsers) {
      const existingUser = await db.getUserById(user.id);
      if (!existingUser) {
        await db.createUser(user);
      }
    }

    // Add demo danger zones
    const demoDangerZones = [
      {
        id: 'danger-1',
        name: 'High Crime Area - Downtown',
        type: 'crime_hotspot',
        severity: 'high',
        location: { latitude: 40.7128, longitude: -74.0060 },
        radius: 500,
        description: 'Multiple incidents reported in this area'
      },
      {
        id: 'danger-2',
        name: 'Poorly Lit Alley',
        type: 'safety_hazard',
        severity: 'medium',
        location: { latitude: 40.7589, longitude: -73.9851 },
        radius: 200,
        description: 'Poor lighting and limited visibility'
      }
    ];

    // Check if danger zones already exist, if not add them
    for (const dangerZone of demoDangerZones) {
      const existingZone = await db.get(`SELECT * FROM danger_zones WHERE id = ?`, [dangerZone.id]);
      if (!existingZone) {
        await db.addDangerZone(dangerZone);
      }
    }

    console.log('✅ Database initialized with demo data');
  } catch (error) {
    console.error('❌ Error initializing database:', error);
  }
}

// Helper function to calculate distance between two points
function calculateDistance(lat1, lon1, lat2, lon2) {
  const R = 6371e3; // Earth's radius in meters
  const φ1 = lat1 * Math.PI/180;
  const φ2 = lat2 * Math.PI/180;
  const Δφ = (lat2-lat1) * Math.PI/180;
  const Δλ = (lon2-lon1) * Math.PI/180;

  const a = Math.sin(Δφ/2) * Math.sin(Δφ/2) +
          Math.cos(φ1) * Math.cos(φ2) *
          Math.sin(Δλ/2) * Math.sin(Δλ/2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));

  return R * c; // Distance in meters
}

// Comprehensive HERE API Utility Functions
const hereAPI = {
  // 1. Reverse Geocoding - Convert coordinates to addresses
  async reverseGeocode(lat, lng) {
    try {
      const url = `${HERE_BASE_URL}/v1/revgeocode?at=${lat},${lng}&apikey=${HERE_API_KEY}`;
      const response = await axios.get(url);
      const data = response.data;
      
      if (data.items && data.items.length > 0) {
        const address = data.items[0].address;
        return {
          street: address.street || '',
          houseNumber: address.houseNumber || '',
          city: address.city || '',
          state: address.state || '',
          country: address.country || '',
          postalCode: address.postalCode || '',
          formattedAddress: data.items[0].title || `${lat}, ${lng}`,
          district: address.district || '',
          subdistrict: address.subdistrict || ''
        };
      }
      return { formattedAddress: `${lat}, ${lng}` };
    } catch (error) {
      console.error('HERE Reverse Geocoding error:', error);
      return { formattedAddress: `${lat}, ${lng}` };
    }
  },

  // 2. Forward Geocoding - Convert addresses to coordinates
  async forwardGeocode(address) {
    try {
      const url = `${HERE_BASE_URL}/v1/geocode?q=${encodeURIComponent(address)}&apikey=${HERE_API_KEY}`;
      const response = await axios.get(url);
      const data = response.data;
      
      if (data.items && data.items.length > 0) {
        const item = data.items[0];
        return {
          latitude: item.position.lat,
          longitude: item.position.lng,
          formattedAddress: item.title,
          confidence: item.scoring?.queryScore || 0
        };
      }
      return null;
    } catch (error) {
      console.error('HERE Forward Geocoding error:', error);
      return null;
    }
  },

  // 3. Places API - Search for nearby safety places
  async searchNearbyPlaces(lat, lng, categories = ['police', 'hospital', 'pharmacy'], radius = 5000) {
    try {
      const results = [];
      
      for (const category of categories) {
        const url = `${HERE_BASE_URL}/v1/discover?at=${lat},${lng}&q=${category}&apikey=${HERE_API_KEY}&limit=10`;
        const response = await axios.get(url);
        const data = response.data;
        
        if (data.items) {
          data.items.forEach(item => {
            results.push({
              id: item.id,
              title: item.title,
              category: category,
              address: item.address?.label || '',
              position: item.position,
              distance: calculateDistance(lat, lng, item.position.lat, item.position.lng),
              icon: this.getCategoryIcon(category),
              openingHours: item.openingHours?.[0] || null,
              phone: item.contacts?.[0]?.phone?.[0]?.value || null
            });
          });
        }
      }
      
      return results.sort((a, b) => a.distance - b.distance);
    } catch (error) {
      console.error('HERE Places search error:', error);
      return [];
    }
  },

  // 4. Routing API - Get safe routes between points
  async getSafeRoute(startLat, startLng, endLat, endLng, transportMode = 'car') {
    try {
      const url = `${HERE_ROUTING_BASE_URL}/v8/routes?transportMode=${transportMode}&origin=${startLat},${startLng}&destination=${endLat},${endLng}&apikey=${HERE_API_KEY}&return=polyline,summary,actions`;
      const response = await axios.get(url);
      const data = response.data;
      
      if (data.routes && data.routes.length > 0) {
        const route = data.routes[0];
        return {
          distance: route.summary.distance,
          duration: route.summary.duration,
          polyline: route.sections[0].polyline,
          safetyScore: this.calculateSafetyScore(route),
          instructions: route.sections[0].actions || [],
          transportMode: transportMode
        };
      }
      return null;
    } catch (error) {
      console.error('HERE Routing error:', error);
      return null;
    }
  },

  // 5. Traffic API - Get real-time traffic conditions
  async getTrafficConditions(lat, lng, radius = 5000) {
    try {
      const url = `${HERE_BASE_URL}/v1/traffic?at=${lat},${lng}&radius=${radius}&apikey=${HERE_API_KEY}`;
      const response = await axios.get(url);
      const data = response.data;
      
      if (data.results) {
        return data.results.map(incident => ({
          id: incident.id,
          type: incident.type,
          severity: incident.severity,
          description: incident.shortDesc,
          location: incident.location,
          startTime: incident.startTime,
          endTime: incident.endTime
        }));
      }
      return [];
    } catch (error) {
      console.error('HERE Traffic API error:', error);
      return [];
    }
  },

  // 6. Weather API - Get weather conditions for safety
  async getWeatherConditions(lat, lng) {
    try {
      const url = `${HERE_BASE_URL}/v1/weather?product=observation&latitude=${lat}&longitude=${lng}&apikey=${HERE_API_KEY}`;
      const response = await axios.get(url);
      const data = response.data;
      
      if (data.observations && data.observations.length > 0) {
        const obs = data.observations[0];
        return {
          temperature: obs.temperature,
          humidity: obs.humidity,
          windSpeed: obs.windSpeed,
          visibility: obs.visibility,
          weatherDescription: obs.description,
          safetyLevel: this.calculateWeatherSafety(obs)
        };
      }
      return null;
    } catch (error) {
      console.error('HERE Weather API error:', error);
      return null;
    }
  },

  // 7. Fleet Telematics - Track user location
  async trackLocation(userId, lat, lng, timestamp = new Date()) {
    try {
      // In a real implementation, this would use HERE Fleet Telematics API
      // For demo purposes, we'll simulate tracking
      const trackingData = {
        userId,
        position: { lat, lng },
        timestamp,
        speed: Math.random() * 50, // Simulated speed
        heading: Math.random() * 360, // Simulated heading
        accuracy: 5 + Math.random() * 10 // Simulated accuracy
      };
      
      console.log(`📍 HERE Tracking: User ${userId} at ${lat}, ${lng}`);
      return trackingData;
    } catch (error) {
      console.error('HERE Fleet Telematics error:', error);
      return null;
    }
  },

  // 8. Map Images - Generate map images for visualization
  async getMapImage(lat, lng, zoom = 15, width = 400, height = 300) {
    try {
      const url = `${HERE_MAPS_BASE_URL}/maptile/2.1/maptile/newest/normal.day/${zoom}/${Math.floor((lng + 180) / 360 * Math.pow(2, zoom))}/${Math.floor((1 - Math.log(Math.tan(lat * Math.PI / 180) + 1 / Math.cos(lat * Math.PI / 180)) / Math.PI) / 2 * Math.pow(2, zoom))}/256/png8?apikey=${HERE_API_KEY}`;
      return url;
    } catch (error) {
      console.error('HERE Map Image error:', error);
      return null;
    }
  },

  // Helper functions
  calculateSafetyScore(route) {
    const distance = route.summary.distance;
    const duration = route.summary.duration;
    
    let score = 100;
    if (distance > 10000) score -= 20; // Long distance
    if (duration > 1800) score -= 15;  // Long duration
    
    return Math.max(0, Math.min(100, score));
  },

  calculateWeatherSafety(weather) {
    let safetyLevel = 'good';
    
    if (weather.visibility < 1000) safetyLevel = 'poor';
    else if (weather.windSpeed > 20) safetyLevel = 'moderate';
    else if (weather.temperature < 0 || weather.temperature > 40) safetyLevel = 'moderate';
    
    return safetyLevel;
  },

  getCategoryIcon(category) {
    const icons = {
      police: '🚔',
      hospital: '🏥',
      pharmacy: '💊',
      gas_station: '⛽',
      atm: '🏧',
      restaurant: '🍽️',
      hotel: '🏨',
      bank: '🏦',
      school: '🏫',
      fire_station: '🚒'
    };
    return icons[category] || '📍';
  }
};

// API Routes

// User registration
app.post('/api/auth/register', (req, res) => {
  const { name, email, phone, password } = req.body;
  
  // Check if user already exists
  const existingUser = users.find(u => u.email === email);
  if (existingUser) {
    return res.status(400).json({ message: 'User already exists' });
  }

  const user = {
    id: uuidv4(),
    name,
    email,
    phone,
    password, // In production, hash this password
    emergencyContacts: [],
    createdAt: new Date()
  };

  users.push(user);
  res.status(201).json({ message: 'User registered successfully', user: { id: user.id, name: user.name, email: user.email } });
});

// User login
app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body;
  
  const user = users.find(u => u.email === email && u.password === password);
  if (!user) {
    return res.status(401).json({ message: 'Invalid credentials' });
  }

  res.json({ 
    message: 'Login successful', 
    user: { id: user.id, name: user.name, email: user.email, phone: user.phone }
  });
});

// Mobile number login endpoint
app.post('/api/auth/mobile-login', async (req, res) => {
  const { phone, name } = req.body;
  
  if (!phone) {
    return res.status(400).json({ error: 'Phone number is required' });
  }
  
  try {
    // Check if user already exists
    let user = await db.getUserByPhone(phone);
    
    if (!user) {
      // Create new user
      user = {
        id: uuidv4(),
        name: name || `User ${phone}`,
        email: `${phone}@example.com`,
        phone: phone
      };
      await db.createUser(user);
      console.log(`👤 New user created: ${user.name} (${user.phone})`);
    } else {
      console.log(`👤 User logged in: ${user.name} (${user.phone})`);
    }
    
    res.json({
      message: 'Mobile login successful',
      user: user
    });
  } catch (error) {
    console.error('❌ Mobile login error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Update user's emergency contacts
app.post('/api/user/emergency-contacts', async (req, res) => {
  const { userId, emergencyContacts } = req.body;
  
  if (!userId) {
    return res.status(400).json({ error: 'User ID is required' });
  }
  
  try {
    const user = await db.getUserById(userId);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }
    
    // Update emergency contacts in database
    await db.updateEmergencyContacts(userId, emergencyContacts || []);
    
    res.json({
      message: 'Emergency contacts updated successfully',
      user: {
        id: user.id,
        name: user.name,
        phone: user.phone,
        emergencyContacts: emergencyContacts || []
      }
    });
  } catch (error) {
    console.error('❌ Update emergency contacts error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get user's emergency contacts
app.get('/api/user/:userId/emergency-contacts', async (req, res) => {
  const { userId } = req.params;
  
  try {
    const user = await db.getUserById(userId);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }
    
    const emergencyContacts = await db.getEmergencyContacts(userId);
    console.log(`📱 Retrieved emergency contacts for ${user.name}: ${emergencyContacts.length} contacts`);
    
    res.json({
      emergencyContacts: emergencyContacts
    });
  } catch (error) {
    console.error('❌ Get emergency contacts error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Update user location
app.post('/api/location/update', async (req, res) => {
  const { userId, latitude, longitude, address } = req.body;

  try {
    const location = {
      latitude,
      longitude,
      address
    };

    // Save location to database
    await db.addLocation(userId, location);

    // Get danger zones from database
    const dangerZones = await db.getDangerZones();
    const nearbyDangerZones = dangerZones.filter(zone => {
      const distance = calculateDistance(latitude, longitude, zone.latitude, zone.longitude);
      return distance <= zone.radius;
    });

    // Get user geofences from database and check for violations
    console.log(`\n🔍 GEOFENCE MONITORING - Location Update`);
    console.log(`👤 User: ${userId}`);
    console.log(`📍 Location: ${latitude.toFixed(6)}, ${longitude.toFixed(6)}`);
    console.log(`⏰ Timestamp: ${new Date().toISOString()}`);
    
    const userGeofences = await db.getGeofences(userId);
    console.log(`🏷️ Found ${userGeofences.length} geofences for user`);
    
    const geofenceAlerts = [];
    const violations = [];

    // Get user info for notifications
    const user = await db.getUserById(userId);
    const userName = user ? user.name : 'Unknown User';
    console.log(`👤 User Name: ${userName}`);

    for (const geofence of userGeofences) {
      const distance = calculateDistance(latitude, longitude, geofence.latitude, geofence.longitude);
      const isCurrentlyInside = distance <= geofence.radius;
      
      console.log(`\n🏷️ Checking Geofence: ${geofence.name}`);
      console.log(`🏷️ Type: ${geofence.type}`);
      console.log(`🏷️ Center: ${geofence.latitude.toFixed(6)}, ${geofence.longitude.toFixed(6)}`);
      console.log(`🏷️ Radius: ${geofence.radius}m`);
      console.log(`📏 Distance: ${distance.toFixed(2)}m`);
      console.log(`📍 Currently Inside: ${isCurrentlyInside}`);
      
      // Get previous state
      const previousState = await db.getGeofenceState(userId, geofence.id);
      const wasPreviouslyInside = previousState ? previousState.is_inside : false;
      console.log(`📊 Previously Inside: ${wasPreviouslyInside}`);
      
      // Update current state
      await db.updateGeofenceState(userId, geofence.id, isCurrentlyInside);
      console.log(`💾 Updated geofence state in database`);
      
      // Check for violations
      if (isCurrentlyInside && !wasPreviouslyInside) {
        console.log(`🚨 VIOLATION: User ENTERED geofence "${geofence.name}"`);
        // User entered geofence
        geofenceAlerts.push({
          geofenceId: geofence.id,
          geofenceName: geofence.name,
          type: geofence.type,
          alertType: 'entry'
        });
        
        // If it's an unsafe zone, send notifications
        if (geofence.type === 'unsafe') {
          console.log(`⚠️ UNSAFE ZONE ENTRY - Adding to violation list`);
          violations.push({
            type: 'unsafe_entry',
            geofenceName: geofence.name,
            geofenceId: geofence.id
          });
        } else {
          console.log(`✅ Safe zone entry - No notification needed`);
        }
      } else if (!isCurrentlyInside && wasPreviouslyInside) {
        console.log(`🚨 VIOLATION: User EXITED geofence "${geofence.name}"`);
        // User exited geofence
        geofenceAlerts.push({
          geofenceId: geofence.id,
          geofenceName: geofence.name,
          type: geofence.type,
          alertType: 'exit'
        });
        
        // If it was a safe zone, send notifications
        if (geofence.type === 'safe') {
          console.log(`⚠️ SAFE ZONE EXIT - Adding to violation list`);
          violations.push({
            type: 'safe_exit',
            geofenceName: geofence.name,
            geofenceId: geofence.id
          });
        } else {
          console.log(`✅ Unsafe zone exit - No notification needed`);
        }
      } else {
        console.log(`✅ No state change - No violation`);
      }
    }

    console.log(`\n📊 VIOLATION SUMMARY:`);
    console.log(`📊 Total violations detected: ${violations.length}`);
    violations.forEach((violation, index) => {
      console.log(`📊 Violation ${index + 1}: ${violation.type} - ${violation.geofenceName}`);
    });

    // Send notifications for violations
    if (violations.length > 0) {
      console.log(`\n📱 Sending notifications for ${violations.length} violations...`);
      for (const violation of violations) {
        console.log(`📱 Processing violation: ${violation.type} - ${violation.geofenceName}`);
        await sendGeofenceViolationNotifications(
          userId, 
          userName, 
          location, 
          violation.type, 
          violation.geofenceName
        );
      }
    } else {
      console.log(`✅ No violations detected - No notifications sent`);
    }
    
    console.log(`🔍 GEOFENCE MONITORING COMPLETED\n`);

    // Emit real-time updates
    io.emit('locationUpdate', { userId, location, nearbyDangerZones, geofenceAlerts });

    res.json({
      message: 'Location updated successfully',
      location,
      nearbyDangerZones,
      geofenceAlerts
    });
  } catch (error) {
    console.error('❌ Location update error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Trigger SOS alert
app.post('/api/emergency/sos', async (req, res) => {
  const { userId, latitude, longitude, message } = req.body;

  try {
    const alert = {
      id: uuidv4(),
      userId,
      location: { latitude, longitude },
      message: message || 'SOS Alert - Emergency assistance needed',
      type: 'sos',
      status: 'active',
      timestamp: new Date()
    };

    // Add alert to database
    await db.addEmergencyAlert(alert);

    // Find user and notify emergency contacts
    const user = await db.getUserById(userId);
    let smsResults = [];
    
    if (user) {
      const emergencyContacts = await db.getEmergencyContacts(userId);
      
      if (emergencyContacts && emergencyContacts.length > 0) {
        try {
          smsResults = await sendSMSToContacts(
            emergencyContacts, 
            alert.message, 
            alert.location, 
            user.name
          );
          console.log(`📱 SMS notifications processed for ${user.name}`);
        } catch (error) {
          console.error('Error sending SMS notifications:', error);
        }
      } else {
        console.log(`⚠️ No emergency contacts found for user ${user.name}`);
      }
    } else {
      console.log(`⚠️ User not found: ${userId}`);
    }

    // Emit real-time alert
    io.emit('emergencyAlert', alert);

    res.json({
      message: 'SOS alert triggered successfully',
      alert,
      smsResults: smsResults
    });
  } catch (error) {
    console.error('❌ SOS alert error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get emergency alerts
app.get('/api/emergency/alerts', async (req, res) => {
  try {
    const alerts = await db.getEmergencyAlerts();
    res.json({ alerts: alerts });
  } catch (error) {
    console.error('❌ Get emergency alerts error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Create geofence
app.post('/api/geofence/create', async (req, res) => {
  const { userId, name, type, center, radius, description } = req.body;

  console.log(`\n🏗️ GEOFENCE CREATION REQUEST`);
  console.log(`👤 User ID: ${userId}`);
  console.log(`🏷️ Name: ${name}`);
  console.log(`🏷️ Type: ${type}`);
  console.log(`📍 Center: ${center ? `${center.latitude}, ${center.longitude}` : 'Not provided'}`);
  console.log(`📏 Radius: ${radius}m`);
  console.log(`⏰ Timestamp: ${new Date().toISOString()}`);

  try {
    // Validate required fields
    if (!userId) {
      console.log(`❌ Validation failed: User ID is required`);
      return res.status(400).json({ error: 'User ID is required' });
    }
    if (!name) {
      console.log(`❌ Validation failed: Geofence name is required`);
      return res.status(400).json({ error: 'Geofence name is required' });
    }
    if (!center || !center.latitude || !center.longitude) {
      console.log(`❌ Validation failed: Valid center coordinates are required`);
      return res.status(400).json({ error: 'Valid center coordinates are required' });
    }
    if (!radius || radius <= 0) {
      console.log(`❌ Validation failed: Valid radius is required`);
      return res.status(400).json({ error: 'Valid radius is required' });
    }

    console.log(`✅ All validations passed`);

    const geofence = {
      name,
      type: type || 'safe',
      latitude: center.latitude,
      longitude: center.longitude,
      radius: parseInt(radius)
    };

    console.log(`💾 Saving geofence to database...`);
    const savedGeofence = await db.addGeofence(userId, geofence);
    console.log(`✅ Geofence created in database: ${savedGeofence.id}`);
    console.log(`✅ Geofence creation completed successfully\n`);

    res.json({
      message: 'Geofence created successfully',
      geofence: savedGeofence
    });
  } catch (error) {
    console.error(`\n❌ GEOFENCE CREATION ERROR:`);
    console.error(`❌ User ID: ${userId}`);
    console.error(`❌ Geofence Name: ${name}`);
    console.error(`❌ Error: ${error.message}`);
    console.error(`❌ Stack: ${error.stack}`);
    console.error(`❌ Timestamp: ${new Date().toISOString()}\n`);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get user geofences
app.get('/api/geofence/list/:userId', async (req, res) => {
  const { userId } = req.params;
  
  console.log(`\n📋 GEOFENCE LIST REQUEST`);
  console.log(`👤 User ID: ${userId}`);
  console.log(`⏰ Timestamp: ${new Date().toISOString()}`);
  
  try {
    const userGeofences = await db.getGeofences(userId);
    console.log(`📋 Found ${userGeofences.length} geofences for user ${userId}`);
    
    userGeofences.forEach((geofence, index) => {
      console.log(`📋 Geofence ${index + 1}: ${geofence.name} (${geofence.type}) - ${geofence.radius}m radius`);
    });
    
    console.log(`✅ Geofence list retrieved successfully\n`);
    res.json({ geofences: userGeofences });
  } catch (error) {
    console.error(`\n❌ GEOFENCE LIST ERROR:`);
    console.error(`❌ User ID: ${userId}`);
    console.error(`❌ Error: ${error.message}`);
    console.error(`❌ Stack: ${error.stack}`);
    console.error(`❌ Timestamp: ${new Date().toISOString()}\n`);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Report crime
app.post('/api/crime/report', async (req, res) => {
  const { reporterId, latitude, longitude, crimeType, description, severity, isAnonymous } = req.body;

  try {
    const report = {
      userId: reporterId,
      latitude,
      longitude,
      crimeType,
      description,
      severity: severity || 'medium',
      isAnonymous: isAnonymous || false,
      status: 'reported',
      timestamp: new Date()
    };

    const savedReport = await db.addCrimeReport(report);
    console.log(`🚨 Crime report added to database: ${savedReport.id}`);

    res.json({
      message: 'Crime report submitted successfully',
      report: savedReport
    });
  } catch (error) {
    console.error('❌ Crime report error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get crime heatmap data
app.get('/api/crime/heatmap', async (req, res) => {
  const { latitude, longitude, radius = 5000 } = req.query;

  try {
    // Get all crime reports from database
    const allCrimes = await db.getCrimeReports();
    
    // Filter crimes within radius
    const nearbyCrimes = allCrimes.filter(crime => {
      const distance = calculateDistance(
        parseFloat(latitude), parseFloat(longitude),
        crime.latitude, crime.longitude
      );
      return distance <= parseInt(radius);
    });

    // Generate heatmap data
    const heatmapData = nearbyCrimes.map(crime => {
      // Assign weight based on crime type since severity column doesn't exist
      let weight = 1; // default low
      if (crime.crime_type === 'assault') weight = 3; // high severity
      else if (crime.crime_type === 'harassment' || crime.crime_type === 'stalking') weight = 2; // medium severity
      
      return {
        lat: crime.latitude,
        lng: crime.longitude,
        weight: weight,
        crimeType: crime.crime_type,
        timestamp: crime.timestamp
      };
    });

  res.json({
    heatmapData,
    totalCrimes: nearbyCrimes.length,
    bounds: {
      center: { lat: parseFloat(latitude), lng: parseFloat(longitude) },
      radius: parseInt(radius)
    }
  });
}catch (error) {
    console.error('❌ Get crime heatmap error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});


// Get danger zones
app.get('/api/danger-zones', async (req, res) => {
  const { latitude, longitude, radius = 2000 } = req.query;

  try {
    const dangerZones = await db.getDangerZones();
    const nearbyZones = dangerZones.filter(zone => {
      const distance = calculateDistance(
        parseFloat(latitude), parseFloat(longitude),
        zone.latitude, zone.longitude
      );
      return distance <= parseInt(radius);
    });

    res.json({
      dangerZones: nearbyZones,
      totalFound: nearbyZones.length,
      searchRadius: parseInt(radius)
    });
  } catch (error) {
    console.error('❌ Get danger zones error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get dashboard stats
app.get('/api/admin/stats', async (req, res) => {
  try {
    const stats = await db.getStats();
    res.json(stats);
  } catch (error) {
    console.error('❌ Get stats error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get geofence violations for admin dashboard
app.get('/api/admin/geofence-violations', async (req, res) => {
  try {
    // In a real app, this would query a violations log table
    // For now, we'll return a message indicating the feature is working
    res.json({
      message: 'Geofence violation monitoring is active',
      note: 'Violations are logged to console and sent via SMS to emergency contacts'
    });
  } catch (error) {
    console.error('❌ Get geofence violations error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ==================== HERE API ENDPOINTS ====================

// 1. Reverse Geocoding - Convert coordinates to addresses
app.get('/api/here/reverse-geocode', async (req, res) => {
  const { lat, lng } = req.query;
  
  if (!lat || !lng) {
    return res.status(400).json({ error: 'Latitude and longitude are required' });
  }

  try {
    console.log(`🗺️ HERE API: Reverse geocoding for ${lat}, ${lng}`);
    const address = await hereAPI.reverseGeocode(parseFloat(lat), parseFloat(lng));
    console.log(`✅ HERE API: Address resolved: ${address.formattedAddress}`);
    
    res.json({
      success: true,
      address: address
    });
  } catch (error) {
    console.error('❌ HERE Reverse geocoding error:', error);
    res.status(500).json({ error: 'Failed to reverse geocode location' });
  }
});

// 2. Forward Geocoding - Convert addresses to coordinates
app.get('/api/here/forward-geocode', async (req, res) => {
  const { address } = req.query;
  
  if (!address) {
    return res.status(400).json({ error: 'Address is required' });
  }

  try {
    console.log(`🗺️ HERE API: Forward geocoding for "${address}"`);
    const location = await hereAPI.forwardGeocode(address);
    
    if (location) {
      console.log(`✅ HERE API: Location found: ${location.latitude}, ${location.longitude}`);
      res.json({
        success: true,
        location: location
      });
    } else {
      res.status(404).json({ error: 'Address not found' });
    }
  } catch (error) {
    console.error('❌ HERE Forward geocoding error:', error);
    res.status(500).json({ error: 'Failed to geocode address' });
  }
});

// 3. Search nearby safety places
app.get('/api/here/nearby-places', async (req, res) => {
  const { lat, lng, categories, radius } = req.query;
  
  if (!lat || !lng) {
    return res.status(400).json({ error: 'Latitude and longitude are required' });
  }

  try {
    console.log(`🗺️ HERE API: Searching nearby places for ${lat}, ${lng}`);
    const categoriesArray = categories ? categories.split(',') : ['police', 'hospital', 'pharmacy', 'fire_station'];
    const searchRadius = radius ? parseInt(radius) : 5000;
    
    const places = await hereAPI.searchNearbyPlaces(
      parseFloat(lat), 
      parseFloat(lng), 
      categoriesArray, 
      searchRadius
    );
    
    console.log(`✅ HERE API: Found ${places.length} nearby places`);
    
    res.json({
      success: true,
      places: places,
      totalFound: places.length,
      searchRadius: searchRadius
    });
  } catch (error) {
    console.error('❌ HERE Places search error:', error);
    res.status(500).json({ error: 'Failed to search nearby places' });
  }
});

// 4. Get safe route between two points
app.get('/api/here/safe-route', async (req, res) => {
  const { startLat, startLng, endLat, endLng, transportMode } = req.query;
  
  if (!startLat || !startLng || !endLat || !endLng) {
    return res.status(400).json({ error: 'Start and end coordinates are required' });
  }

  try {
    console.log(`🗺️ HERE API: Getting safe route from ${startLat},${startLng} to ${endLat},${endLng}`);
    
    const route = await hereAPI.getSafeRoute(
      parseFloat(startLat), 
      parseFloat(startLng), 
      parseFloat(endLat), 
      parseFloat(endLng),
      transportMode || 'car'
    );
    
    if (route) {
      console.log(`✅ HERE API: Route found - Distance: ${route.distance}m, Duration: ${route.duration}s, Safety Score: ${route.safetyScore}`);
      
      res.json({
        success: true,
        route: route
      });
    } else {
      res.status(404).json({ error: 'No route found' });
    }
  } catch (error) {
    console.error('❌ HERE Routing error:', error);
    res.status(500).json({ error: 'Failed to get safe route' });
  }
});

// 5. Get traffic conditions
app.get('/api/here/traffic', async (req, res) => {
  const { lat, lng, radius } = req.query;
  
  if (!lat || !lng) {
    return res.status(400).json({ error: 'Latitude and longitude are required' });
  }

  try {
    console.log(`🗺️ HERE API: Getting traffic conditions for ${lat}, ${lng}`);
    const searchRadius = radius ? parseInt(radius) : 5000;
    
    const traffic = await hereAPI.getTrafficConditions(
      parseFloat(lat), 
      parseFloat(lng), 
      searchRadius
    );
    
    console.log(`✅ HERE API: Found ${traffic.length} traffic incidents`);
    
    res.json({
      success: true,
      traffic: traffic,
      totalIncidents: traffic.length,
      searchRadius: searchRadius
    });
  } catch (error) {
    console.error('❌ HERE Traffic API error:', error);
    res.status(500).json({ error: 'Failed to get traffic conditions' });
  }
});

// 6. Get weather conditions
app.get('/api/here/weather', async (req, res) => {
  const { lat, lng } = req.query;
  
  if (!lat || !lng) {
    return res.status(400).json({ error: 'Latitude and longitude are required' });
  }

  try {
    console.log(`🗺️ HERE API: Getting weather conditions for ${lat}, ${lng}`);
    
    const weather = await hereAPI.getWeatherConditions(
      parseFloat(lat), 
      parseFloat(lng)
    );
    
    if (weather) {
      console.log(`✅ HERE API: Weather retrieved - ${weather.weatherDescription}, Safety: ${weather.safetyLevel}`);
      
      res.json({
        success: true,
        weather: weather
      });
    } else {
      res.status(404).json({ error: 'Weather data not available' });
    }
  } catch (error) {
    console.error('❌ HERE Weather API error:', error);
    res.status(500).json({ error: 'Failed to get weather conditions' });
  }
});

// 7. Track user location (Fleet Telematics)
app.post('/api/here/track', async (req, res) => {
  const { userId, lat, lng, timestamp } = req.body;
  
  if (!userId || !lat || !lng) {
    return res.status(400).json({ error: 'User ID, latitude, and longitude are required' });
  }

  try {
    console.log(`🗺️ HERE API: Tracking user ${userId} at ${lat}, ${lng}`);
    
    const trackingData = await hereAPI.trackLocation(
      userId, 
      parseFloat(lat), 
      parseFloat(lng), 
      timestamp ? new Date(timestamp) : new Date()
    );
    
    if (trackingData) {
      console.log(`✅ HERE API: Tracking data recorded for user ${userId}`);
      
      res.json({
        success: true,
        tracking: trackingData
      });
    } else {
      res.status(500).json({ error: 'Failed to track location' });
    }
  } catch (error) {
    console.error('❌ HERE Fleet Telematics error:', error);
    res.status(500).json({ error: 'Failed to track location' });
  }
});

// 8. Get map image
app.get('/api/here/map-image', async (req, res) => {
  const { lat, lng, zoom, width, height } = req.query;
  
  if (!lat || !lng) {
    return res.status(400).json({ error: 'Latitude and longitude are required' });
  }

  try {
    console.log(`🗺️ HERE API: Generating map image for ${lat}, ${lng}`);
    
    const mapUrl = await hereAPI.getMapImage(
      parseFloat(lat), 
      parseFloat(lng), 
      zoom ? parseInt(zoom) : 15,
      width ? parseInt(width) : 400,
      height ? parseInt(height) : 300
    );
    
    if (mapUrl) {
      console.log(`✅ HERE API: Map image generated`);
      
      res.json({
        success: true,
        mapUrl: mapUrl
      });
    } else {
      res.status(500).json({ error: 'Failed to generate map image' });
    }
  } catch (error) {
    console.error('❌ HERE Map Image error:', error);
    res.status(500).json({ error: 'Failed to generate map image' });
  }
});

// 9. Enhanced location update with all HERE APIs
app.post('/api/location/update-enhanced', async (req, res) => {
  const { userId, latitude, longitude, address } = req.body;

  try {
    console.log(`\n🗺️ ENHANCED LOCATION UPDATE with HERE APIs`);
    console.log(`👤 User: ${userId}`);
    console.log(`📍 Location: ${latitude.toFixed(6)}, ${longitude.toFixed(6)}`);
    console.log(`⏰ Timestamp: ${new Date().toISOString()}`);

    const location = {
      latitude,
      longitude,
      address: address || 'Current Location'
    };

    // Save location to database
    await db.addLocation(userId, location);

    // Get enhanced address from HERE API
    console.log(`🗺️ Getting enhanced address from HERE API...`);
    const hereAddress = await hereAPI.reverseGeocode(latitude, longitude);
    console.log(`✅ HERE Address: ${hereAddress.formattedAddress}`);

    // Search for nearby safety places
    console.log(`🗺️ Searching for nearby safety places...`);
    const nearbyPlaces = await hereAPI.searchNearbyPlaces(latitude, longitude, ['police', 'hospital', 'fire_station'], 2000);
    console.log(`✅ Found ${nearbyPlaces.length} nearby safety places`);

    // Get traffic conditions
    console.log(`🗺️ Getting traffic conditions...`);
    const trafficConditions = await hereAPI.getTrafficConditions(latitude, longitude, 3000);
    console.log(`✅ Found ${trafficConditions.length} traffic incidents`);

    // Get weather conditions
    console.log(`🗺️ Getting weather conditions...`);
    const weatherConditions = await hereAPI.getWeatherConditions(latitude, longitude);
    console.log(`✅ Weather: ${weatherConditions ? weatherConditions.weatherDescription : 'N/A'}`);

    // Track location using Fleet Telematics
    console.log(`🗺️ Tracking location...`);
    const trackingData = await hereAPI.trackLocation(userId, latitude, longitude);
    console.log(`✅ Location tracked`);

    // Get danger zones from database
    const dangerZones = await db.getDangerZones();
    const nearbyDangerZones = dangerZones.filter(zone => {
      const distance = calculateDistance(latitude, longitude, zone.latitude, zone.longitude);
      return distance <= zone.radius;
    });

    // Get user geofences and check for violations (existing logic)
    const userGeofences = await db.getGeofences(userId);
    const geofenceAlerts = [];
    const violations = [];

    const user = await db.getUserById(userId);
    const userName = user ? user.name : 'Unknown User';

    for (const geofence of userGeofences) {
      const distance = calculateDistance(latitude, longitude, geofence.latitude, geofence.longitude);
      const isCurrentlyInside = distance <= geofence.radius;
      
      const previousState = await db.getGeofenceState(userId, geofence.id);
      const wasPreviouslyInside = previousState ? previousState.is_inside : false;
      
      await db.updateGeofenceState(userId, geofence.id, isCurrentlyInside);
      
      if (isCurrentlyInside && !wasPreviouslyInside) {
        geofenceAlerts.push({
          geofenceId: geofence.id,
          geofenceName: geofence.name,
          type: geofence.type,
          alertType: 'entry'
        });
        
        if (geofence.type === 'unsafe') {
          violations.push({
            type: 'unsafe_entry',
            geofenceName: geofence.name,
            geofenceId: geofence.id
          });
        }
      } else if (!isCurrentlyInside && wasPreviouslyInside) {
        geofenceAlerts.push({
          geofenceId: geofence.id,
          geofenceName: geofence.name,
          type: geofence.type,
          alertType: 'exit'
        });
        
        if (geofence.type === 'safe') {
          violations.push({
            type: 'safe_exit',
            geofenceName: geofence.name,
            geofenceId: geofence.id
          });
        }
      }
    }

    // Send notifications for violations
    if (violations.length > 0) {
      console.log(`📱 Sending notifications for ${violations.length} violations...`);
      for (const violation of violations) {
        await sendGeofenceViolationNotifications(
          userId, 
          userName, 
          location, 
          violation.type, 
          violation.geofenceName
        );
      }
    }

    // Emit real-time updates
    io.emit('locationUpdate', { 
      userId, 
      location, 
      nearbyDangerZones, 
      geofenceAlerts,
      hereAddress,
      nearbyPlaces,
      trafficConditions,
      weatherConditions,
      trackingData
    });

    console.log(`✅ Enhanced location update completed successfully\n`);

    res.json({
      message: 'Enhanced location updated successfully',
      location,
      nearbyDangerZones,
      geofenceAlerts,
      hereAddress,
      nearbyPlaces,
      trafficConditions,
      weatherConditions,
      trackingData,
      safetyScore: this.calculateOverallSafetyScore(nearbyPlaces, trafficConditions, weatherConditions)
    });
  } catch (error) {
    console.error('❌ Enhanced location update error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Helper function for overall safety scoring
function calculateOverallSafetyScore(places, traffic, weather) {
  let score = 100;
  
  // Bonus for nearby safety places
  if (places.length > 0) score += Math.min(places.length * 5, 20);
  
  // Penalty for traffic incidents
  if (traffic.length > 0) score -= Math.min(traffic.length * 10, 30);
  
  // Weather impact
  if (weather && weather.safetyLevel === 'poor') score -= 20;
  else if (weather && weather.safetyLevel === 'moderate') score -= 10;
  
  return Math.max(0, Math.min(100, score));
}

// Get all emergency alerts for admin
app.get('/api/admin/alerts', async (req, res) => {
  try {
    const alerts = await db.getEmergencyAlerts();
    res.json({ alerts: alerts });
  } catch (error) {
    console.error('❌ Get admin alerts error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get all crime reports for admin
app.get('/api/admin/crime-reports', async (req, res) => {
  try {
    const reports = await db.getCrimeReports();
    res.json({ reports: reports });
  } catch (error) {
    console.error('❌ Get admin crime reports error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Socket.io for real-time communication
io.on('connection', (socket) => {
  console.log('User connected:', socket.id);

  socket.on('join-room', (userId) => {
    socket.join(userId);
    console.log(`User ${userId} joined room`);
  });

  socket.on('disconnect', () => {
    console.log('User disconnected:', socket.id);
  });
});

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({ status: 'OK', timestamp: new Date().toISOString() });
});

// Serve React app (only in production)
if (process.env.NODE_ENV === 'production') {
  app.get('*', (req, res) => {
    res.sendFile(__dirname + '/client/build/index.html');
  });
}

const PORT = process.env.PORT || 5000;

// Initialize database and start server
async function startServer() {
  try {
    await initializeDatabase();
    
    server.listen(PORT, () => {
      console.log(`🚀 Women Safety App server running on port ${PORT}`);
      console.log(`📱 API endpoints available at http://localhost:${PORT}/api`);
      console.log(`🌐 Web app available at http://localhost:${PORT}`);
      console.log(`🗄️ SQLite database: women_safety.db`);
    });
  } catch (error) {
    console.error('❌ Failed to start server:', error);
    process.exit(1);
  }
}

// Graceful shutdown
process.on('SIGINT', () => {
  console.log('\n🛑 Shutting down server...');
  db.close();
  process.exit(0);
});

startServer();

module.exports = { app, io };
