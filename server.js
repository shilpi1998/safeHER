const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const http = require('http');
const socketIo = require('socket.io');
const { v4: uuidv4 } = require('uuid');
const twilio = require('twilio');
const axios = require('axios');
const crypto = require('crypto'); // Added for encryption
const Database = require('./database'); // Added SQLite database

// Load environment variables
dotenv.config();

// ==================== ENCRYPTION UTILITIES ====================

// End-to-End Encryption for sensitive data
const encryptionUtils = {
  // Generate encryption key from environment variable or generate new one
  getEncryptionKey() {
    const key = process.env.ENCRYPTION_KEY || 'safeher-default-key-2024';
    return crypto.createHash('sha256').update(key).digest();
  },
  
  // Encrypt sensitive data
  encryptData(data) {
    try {
      const key = this.getEncryptionKey();
      const iv = crypto.randomBytes(16); // Initialization vector
      const cipher = crypto.createCipher('aes-256-cbc', key);
      
      let encrypted = cipher.update(JSON.stringify(data), 'utf8', 'hex');
      encrypted += cipher.final('hex');
      
      return {
        encrypted: encrypted,
        iv: iv.toString('hex')
      };
    } catch (error) {
      console.error('Encryption error:', error);
      return null;
    }
  },
  
  // Decrypt sensitive data
  decryptData(encryptedData, ivHex) {
    try {
      const key = this.getEncryptionKey();
      const iv = Buffer.from(ivHex, 'hex');
      const decipher = crypto.createDecipher('aes-256-cbc', key);
      
      let decrypted = decipher.update(encryptedData, 'hex', 'utf8');
      decrypted += decipher.final('utf8');
      
      return JSON.parse(decrypted);
    } catch (error) {
      console.error('Decryption error:', error);
      return null;
    }
  },
  
  // Hash sensitive data (one-way encryption)
  hashData(data) {
    return crypto.createHash('sha256').update(JSON.stringify(data)).digest('hex');
  },
  
  // Generate secure random token
  generateSecureToken() {
    return crypto.randomBytes(32).toString('hex');
  }
};

// HERE API Configuration
// Documentation: https://www.here.com/docs/bundle/identity-and-access-management-developer-guide/page/topics/plat-using-apikeys.html
const HERE_API_KEY = process.env.HERE_API_KEY || 'o3TzQ3NHmXLNvJZM1KxgKlesPuGBid-J0s_GF1oXmn8';
const HERE_BASE_URL = 'https://api.here.com';
const HERE_MAPS_BASE_URL = 'https://image.maps.ls.hereapi.com';
const HERE_ROUTING_BASE_URL = 'https://router.hereapi.com';

// Validate HERE API Key on startup
if (!HERE_API_KEY || HERE_API_KEY === 'your_here_api_key_here') {
  console.warn('⚠️  WARNING: HERE API Key not configured properly!');
  console.warn('⚠️  Please set HERE_API_KEY in your .env file');
  console.warn('⚠️  Get your key from: https://platform.here.com/admin/apps');
}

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
    
    // Sync live sessions from database on startup
    await liveLocationSharing.syncSessionsFromDatabase();
    
    // Cleanup expired sessions
    await db.cleanupExpiredSessions();
    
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

// ==================== DANGER ZONE NOTIFICATIONS ====================

// Check for high-crime areas from heatmap data
async function checkHeatmapDangerZones(latitude, longitude) {
  try {
    console.log(`🚨 DANGER ZONE: Checking heatmap data for high-crime areas near ${latitude.toFixed(6)}, ${longitude.toFixed(6)}`);
    
    // Get heatmap data from mumbai_heatmap_data table
    const heatmapData = await db.all(`
      SELECT * FROM mumbai_heatmap_data 
      WHERE safety_score < 50
      ORDER BY crime_density DESC
    `);
    
    const dangerZones = [];
    const searchRadius = 1000; // 1km radius for danger zone detection
    
    for (const point of heatmapData) {
      const distance = calculateDistance(latitude, longitude, point.latitude, point.longitude);
      
      if (distance <= searchRadius) {
        const severity = point.safety_score < 20 ? 'critical' : 
                        point.safety_score < 35 ? 'high' : 'medium';
        
        dangerZones.push({
          id: `heatmap_${point.id}`,
          name: `High Crime Area - ${point.area}`,
          type: 'crime_hotspot',
          severity: severity,
          latitude: point.latitude,
          longitude: point.longitude,
          radius: 500, // 500m radius for notification
          description: `${point.dominant_crime_type} incidents reported. Safety Score: ${point.safety_score}/100`,
          crimeDensity: point.crime_density,
          safetyScore: point.safety_score,
          dominantCrimeType: point.dominant_crime_type,
          source: 'heatmap'
        });
      }
    }
    
    console.log(`🚨 DANGER ZONE: Found ${dangerZones.length} high-crime areas nearby`);
    return dangerZones;
    
  } catch (error) {
    console.error('❌ DANGER ZONE: Error checking heatmap danger zones:', error);
    return [];
  }
}

// Send danger zone notifications
async function sendDangerZoneNotifications(userId, dangerZones, latitude, longitude) {
  try {
    console.log(`🚨 DANGER ZONE: Sending notifications for ${dangerZones.length} danger zones`);
    
    // Get user info
    const user = await db.getUserById(userId);
    const userName = user ? user.name : 'Unknown User';
    
    // Get user's emergency contacts
    const emergencyContacts = await db.getEmergencyContacts(userId);
    
    // Create notification messages
    const notifications = [];
    
    for (const zone of dangerZones) {
      const distance = calculateDistance(latitude, longitude, zone.latitude, zone.longitude);
      
      // Create notification message
      const notification = {
        userId: userId,
        userName: userName,
        type: 'danger_zone_alert',
        title: `⚠️ Danger Zone Alert`,
        message: `You are near a ${zone.severity} risk area: ${zone.name}`,
        details: {
          zoneId: zone.id,
          zoneName: zone.name,
          zoneType: zone.type,
          severity: zone.severity,
          distance: Math.round(distance),
          description: zone.description,
          latitude: zone.latitude,
          longitude: zone.longitude,
          userLatitude: latitude,
          userLongitude: longitude,
          timestamp: new Date().toISOString()
        },
        timestamp: new Date().toISOString()
      };
      
      notifications.push(notification);
      
      // Log the danger zone alert
      console.log(`🚨 DANGER ZONE ALERT:`);
      console.log(`   👤 User: ${userName} (${userId})`);
      console.log(`   📍 Location: ${latitude.toFixed(6)}, ${longitude.toFixed(6)}`);
      console.log(`   ⚠️ Zone: ${zone.name} (${zone.severity} risk)`);
      console.log(`   📏 Distance: ${Math.round(distance)}m`);
      console.log(`   📊 Safety Score: ${zone.safetyScore || 'N/A'}/100`);
      console.log(`   🕐 Time: ${new Date().toISOString()}`);
    }
    
    // Send notifications via Socket.IO
    if (notifications.length > 0) {
      io.to(userId).emit('danger_zone_alert', {
        success: true,
        notifications: notifications,
        totalZones: dangerZones.length
      });
      
      console.log(`📱 DANGER ZONE: Sent ${notifications.length} notifications via Socket.IO`);
    }
    
    // Send SMS to emergency contacts for critical zones
    const criticalZones = dangerZones.filter(zone => zone.severity === 'critical');
    if (criticalZones.length > 0 && emergencyContacts.length > 0) {
      for (const contact of emergencyContacts) {
        const smsMessage = `🚨 URGENT: ${userName} is near a critical danger zone: ${criticalZones[0].name}. Location: ${latitude.toFixed(6)}, ${longitude.toFixed(6)}. Time: ${new Date().toLocaleString()}`;
        
        try {
          await sendSMS(contact.phone, smsMessage);
          console.log(`📱 DANGER ZONE: Sent critical alert SMS to ${contact.name} (${contact.phone})`);
        } catch (smsError) {
          console.error(`❌ DANGER ZONE: Failed to send SMS to ${contact.phone}:`, smsError);
        }
      }
    }
    
    return notifications;
    
  } catch (error) {
    console.error('❌ DANGER ZONE: Error sending notifications:', error);
    return [];
  }
}

// ==================== HERE API UTILITY FUNCTIONS ====================

// Comprehensive HERE API Utility Functions
// HERE API Helper with error handling and logging
const hereAPI = {
  // 1. Reverse Geocoding - Convert coordinates to addresses
  async reverseGeocode(lat, lng) {
    try {
      const url = `${HERE_BASE_URL}/v1/revgeocode?at=${lat},${lng}&apikey=${HERE_API_KEY}`;
      console.log(`📍 HERE API: Reverse Geocoding request for ${lat}, ${lng}`);
      const response = await axios.get(url, {
        timeout: 10000, // 10 second timeout
        headers: {
          'User-Agent': 'SafeHER/1.0',
          'Accept': 'application/json'
        }
      });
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

  // 4. Routing API - Get safe routes between points with crime avoidance
  async getSafeRoute(startLat, startLng, endLat, endLng, transportMode = 'car') {
    try {
      console.log(`🗺️ HERE API: Getting safe route from ${startLat},${startLng} to ${endLat},${endLng}`);
      
      // Get crime data for route safety scoring
      const crimeData = await db.getCrimeReports();
      console.log(`📊 Crime data loaded: ${crimeData.length} incidents`);
      
      const url = `${HERE_ROUTING_BASE_URL}/v8/routes?transportMode=${transportMode}&origin=${startLat},${startLng}&destination=${endLat},${endLng}&apikey=${HERE_API_KEY}&return=polyline,summary,actions`;
      const response = await axios.get(url);
      const data = response.data;
      
      if (data.routes && data.routes.length > 0) {
        const route = data.routes[0];
        
        // Calculate safety score based on crime data
        const safetyScore = await this.calculateRouteSafetyScore(route, crimeData);
        
        // Log the actual route structure for debugging
        console.log('🔍 HERE API Route structure:', JSON.stringify(route, null, 2));
        
        // Handle different possible route structures
        let distance, duration, polyline, instructions;
        
        if (route.sections && route.sections[0]) {
          // New HERE API structure
          distance = route.sections[0].summary?.length || route.sections[0].summary?.distance || 0;
          duration = route.sections[0].summary?.duration || 0;
          polyline = route.sections[0].polyline;
          instructions = route.sections[0].actions || [];
        } else if (route.summary) {
          // Alternative structure
          distance = route.summary.length || route.summary.distance || 0;
          duration = route.summary.duration || 0;
          polyline = route.polyline;
          instructions = route.actions || [];
        } else {
          // Fallback - create a simple route
          console.log('⚠️ Unexpected route structure, creating fallback route');
          distance = calculateDistance(startLat, startLng, endLat, endLng);
          duration = Math.round(distance / 10); // Assume 10 m/s average speed
          polyline = null; // No polyline available
          instructions = [];
        }
        
        console.log(`📍 Route data: Distance=${distance}m, Duration=${duration}s, Polyline=${!!polyline}`);
        
        return {
          distance: distance,
          duration: duration,
          polyline: polyline,
          safetyScore: safetyScore,
          instructions: instructions,
          transportMode: transportMode,
          crimeAvoidance: safetyScore < 70 ? 'Route passes through crime-prone areas' : 'Safe route recommended'
        };
      }
      return null;
    } catch (error) {
      console.error('HERE Routing error:', error);
      return null;
    }
  },
  
  // Calculate route safety score based on crime data
  async calculateRouteSafetyScore(route, crimeData) {
    try {
      let safetyScore = 100; // Start with perfect score
      
      // Get polyline from route (handle different structures)
      let polyline = null;
      if (route.sections && route.sections[0] && route.sections[0].polyline) {
        polyline = route.sections[0].polyline;
      } else if (route.polyline) {
        polyline = route.polyline;
      }
      
      if (!polyline) {
        console.log('⚠️ No polyline available for route safety calculation, using default score');
        return 85; // Default safe score if no polyline
      }
      
      const routePoints = this.decodePolyline(polyline);
      console.log(`🔍 Analyzing ${routePoints.length} route points for crime data`);
      
      for (const point of routePoints) {
        const nearbyCrimes = crimeData.filter(crime => {
          const distance = calculateDistance(
            point.lat, point.lng,
            crime.latitude, crime.longitude
          );
          return distance <= 500; // 500m radius around route
        });
        
        // Reduce score based on crime severity and proximity
        nearbyCrimes.forEach(crime => {
          const distance = calculateDistance(
            point.lat, point.lng,
            crime.latitude, crime.longitude
          );
          
          // Weight reduction based on crime type and distance
          let weightReduction = 0;
          if (crime.weight === 3) { // Assault
            weightReduction = Math.max(15, 20 - (distance / 50)); // 15-20 points
          } else if (crime.weight === 2) { // Harassment/Stalking
            weightReduction = Math.max(8, 12 - (distance / 100)); // 8-12 points
          } else { // Other crimes
            weightReduction = Math.max(3, 6 - (distance / 200)); // 3-6 points
          }
          
          safetyScore -= weightReduction;
        });
      }
      
      const finalScore = Math.max(0, Math.min(100, safetyScore));
      console.log(`🛡️ Route safety score: ${finalScore}/100`);
      
      return finalScore;
    } catch (error) {
      console.error('Route safety calculation error:', error);
      return 85; // Default safe score if calculation fails
    }
  },
  
  // Decode polyline to get route points
  decodePolyline(polyline) {
    const points = [];
    let index = 0;
    let lat = 0;
    let lng = 0;
    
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
      
      points.push({ lat: lat / 1e5, lng: lng / 1e5 });
    }
    
    return points;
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
    
    // Encrypt sensitive emergency contact data
    const encryptedContacts = emergencyContacts.map(contact => {
      const sensitiveData = {
        name: contact.name,
        phone: contact.phone,
        relationship: contact.relationship
      };
      
      const encrypted = encryptionUtils.encryptData(sensitiveData);
      return {
        ...contact,
        encryptedData: encrypted.encrypted,
        iv: encrypted.iv,
        // Remove sensitive data from plain text
        name: '[ENCRYPTED]',
        phone: '[ENCRYPTED]',
        relationship: '[ENCRYPTED]'
      };
    });
    
    // Update emergency contacts in database
    await db.updateEmergencyContacts(userId, encryptedContacts || []);
    
    console.log(`🔐 Emergency contacts encrypted and updated for user ${user.name}`);
    
    res.json({
      message: 'Emergency contacts updated successfully (encrypted)',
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

// Get user's emergency contacts (with decryption)
app.get('/api/user/:userId/emergency-contacts', async (req, res) => {
  const { userId } = req.params;
  
  try {
    const user = await db.getUserById(userId);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }
    
    const encryptedContacts = await db.getEmergencyContacts(userId);
    console.log(`📱 Retrieved emergency contacts for ${user.name}: ${encryptedContacts.length} contacts`);
    
    // Decrypt emergency contact data
    const decryptedContacts = encryptedContacts.map(contact => {
      if (contact.encryptedData && contact.iv) {
        const decrypted = encryptionUtils.decryptData(contact.encryptedData, contact.iv);
        if (decrypted) {
          return {
            ...contact,
            name: decrypted.name,
            phone: decrypted.phone,
            relationship: decrypted.relationship,
            // Remove encrypted fields
            encryptedData: undefined,
            iv: undefined
          };
        }
      }
      return contact;
    });
    
    console.log(`🔓 Emergency contacts decrypted for user ${user.name}`);
    
    res.json({
      success: true,
      contacts: decryptedContacts
    });
  } catch (error) {
    console.error('❌ Get emergency contacts error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Add emergency contact
app.post('/api/emergency-contacts', async (req, res) => {
  console.log('🔄 Emergency contact POST request received:', req.body);
  
  const { userId, name, phone, relationship } = req.body;
  
  if (!userId || !name || !phone) {
    console.error('❌ Missing required fields:', { userId, name, phone });
    return res.status(400).json({ error: 'User ID, name, and phone are required' });
  }
  
  try {
    console.log('🔍 Looking up user:', userId);
    const user = await db.getUserById(userId);
    if (!user) {
      console.error('❌ User not found:', userId);
      return res.status(404).json({ error: 'User not found' });
    }
    
    console.log('✅ User found:', user.name);
    console.log('📱 Adding emergency contact:', { name, phone, relationship });
    
    const contact = await db.addEmergencyContact(userId, { name, phone, relationship });
    console.log(`📱 Emergency contact added for ${user.name}: ${contact.name} (${contact.phone})`);
    
    res.json({
      success: true,
      contact: contact
    });
  } catch (error) {
    console.error('❌ Add emergency contact error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Delete emergency contact
app.delete('/api/emergency-contacts/:contactId', async (req, res) => {
  const { contactId } = req.params;
  
  try {
    await db.deleteEmergencyContact(contactId);
    console.log(`📱 Emergency contact deleted: ${contactId}`);
    
    res.json({
      success: true,
      message: 'Emergency contact deleted successfully'
    });
  } catch (error) {
    console.error('❌ Delete emergency contact error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Clear all live location sessions
app.post('/api/live-location/clear-all', async (req, res) => {
  try {
    console.log('🧹 LIVE LOCATION: Clear all sessions request received');
    
    const result = await liveLocationSharing.clearAllSessions();
    
    if (result.success) {
      res.json({
        success: true,
        message: result.message,
        clearedCount: result.clearedCount
      });
    } else {
      res.status(500).json({
        success: false,
        error: result.error
      });
    }
  } catch (error) {
    console.error('❌ LIVE LOCATION: Clear all sessions error:', error);
    res.status(500).json({ 
      success: false,
      error: 'Failed to clear live location sessions' 
    });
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

    // Check for high-crime areas from heatmap data
    const heatmapDangerZones = await checkHeatmapDangerZones(latitude, longitude);
    const allNearbyDangerZones = [...nearbyDangerZones, ...heatmapDangerZones];

    // Send danger zone notifications
    if (allNearbyDangerZones.length > 0) {
      await sendDangerZoneNotifications(userId, allNearbyDangerZones, latitude, longitude);
    }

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
      dangerZoneAlerts: allNearbyDangerZones.map(zone => ({
        zoneId: zone.id,
        zoneName: zone.name,
        zoneType: zone.type,
        severity: zone.severity,
        distance: Math.round(calculateDistance(latitude, longitude, zone.latitude, zone.longitude)),
        description: zone.description,
        latitude: zone.latitude,
        longitude: zone.longitude,
        safetyScore: zone.safetyScore,
        dominantCrimeType: zone.dominantCrimeType,
        source: zone.source || 'database'
      })),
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
// Get crime heatmap data (general)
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

// Get Mumbai heatmap data (grid-based)
app.get('/api/crime/mumbai-heatmap', async (req, res) => {
  try {
    console.log('🗺️ API: Fetching Mumbai heatmap data');
    
    // Get heatmap data from mumbai_heatmap_data table
    const heatmapData = await db.all(`
      SELECT * FROM mumbai_heatmap_data 
      ORDER BY crime_density DESC
    `);
    
    // Get crime statistics
    const crimeStats = await db.get(`
      SELECT 
        COUNT(*) as total_crimes,
        SUM(CASE WHEN crime_type IN ('murder', 'rape') THEN 1 ELSE 0 END) as critical_crimes,
        SUM(CASE WHEN crime_type IN ('assault', 'robbery') THEN 1 ELSE 0 END) as high_crimes,
        SUM(CASE WHEN crime_type IN ('theft', 'harassment', 'stalking', 'chain_snatching') THEN 1 ELSE 0 END) as medium_crimes,
        SUM(CASE WHEN crime_type IN ('eve_teasing', 'pickpocketing', 'fraud', 'vandalism') THEN 1 ELSE 0 END) as low_crimes
      FROM crime_reports 
      WHERE timestamp >= datetime('now', '-10 days')
      AND latitude BETWEEN 18.9 AND 19.32 AND longitude BETWEEN 72.8 AND 72.95
    `);
    
    // Get crime type breakdown
    const crimeTypes = await db.all(`
      SELECT crime_type, COUNT(*) as count
      FROM crime_reports 
      WHERE timestamp >= datetime('now', '-10 days')
      AND latitude BETWEEN 18.9 AND 19.32 AND longitude BETWEEN 72.8 AND 72.95
      GROUP BY crime_type
      ORDER BY count DESC
    `);
    
    // Get area statistics from heatmap data (which has area and crime_density)
    const areaStats = await db.all(`
      SELECT 
        area,
        SUM(crime_density) as total_crimes,
        AVG(safety_score) as avg_safety_score,
        SUM(CASE WHEN dominant_crime_type IN ('murder', 'rape') THEN crime_density ELSE 0 END) as critical_crimes,
        SUM(CASE WHEN dominant_crime_type IN ('assault', 'robbery') THEN crime_density ELSE 0 END) as high_crimes
      FROM mumbai_heatmap_data 
      GROUP BY area
      ORDER BY total_crimes DESC
      LIMIT 15
    `);
    
    // Calculate average safety score
    const safetyStats = await db.get(`
      SELECT AVG(safety_score) as avg_safety_score
      FROM mumbai_heatmap_data
    `);
    
    console.log(`✅ API: Returning ${heatmapData.length} heatmap points, ${crimeStats.total_crimes} total crimes`);
    
    res.json({
      success: true,
      heatmapData: heatmapData,
      crimeStats: {
        totalCrimes: crimeStats.total_crimes,
        criticalCrimes: crimeStats.critical_crimes,
        highCrimes: crimeStats.high_crimes,
        mediumCrimes: crimeStats.medium_crimes,
        lowCrimes: crimeStats.low_crimes,
        avgSafetyScore: safetyStats.avg_safety_score || 75
      },
      crimeTypes: crimeTypes,
      areaStats: areaStats,
      bounds: {
        north: 19.32,
        south: 18.9,
        east: 72.95,
        west: 72.8
      },
      metadata: {
        generatedAt: new Date().toISOString(),
        dataSource: 'SafeHER Mumbai Database',
        location: 'Mumbai, India',
        timeRange: 'Past 10 days'
      }
    });
    
  } catch (error) {
    console.error('❌ Mumbai heatmap API error:', error);
    res.status(500).json({ 
      success: false,
      error: 'Failed to fetch Mumbai heatmap data' 
    });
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

// ==================== LIVE LOCATION SHARING ====================

// Live Location Sharing functionality
const liveLocationSharing = {
  // Active live location sessions (in-memory for fast access)
  activeSessions: new Map(),
  
  // Start live location sharing session
  async startLiveSharing(userId, duration = 3600000, updateInterval = 30000) { // Default 1 hour, 30 seconds
    try {
      console.log(`📍 LIVE LOCATION: Starting live sharing for user ${userId} with ${updateInterval}ms interval`);
      
      const sessionId = `live_${userId}_${Date.now()}`;
      const session = {
        id: sessionId,
        userId: userId,
        startTime: new Date(),
        endTime: new Date(Date.now() + duration),
        isActive: true,
        lastLocation: null, // Will be updated when first location is received
        sharedWith: [], // Emergency contacts who can view
        shareUrl: `${process.env.BASE_URL || 'http://localhost:5000'}/live-location/${sessionId}`,
        updateInterval: updateInterval
      };
      
      // Store in memory for fast access
      this.activeSessions.set(sessionId, session);
      console.log(`✅ LIVE LOCATION: Session ${sessionId} stored in memory`);
      
      // Persist to database for reliability
      try {
        await db.createLiveSession(session);
        console.log(`💾 LIVE LOCATION: Session ${sessionId} persisted to database`);
      } catch (dbError) {
        console.error(`❌ LIVE LOCATION: Failed to persist session to database:`, dbError);
        // Continue with in-memory session even if database fails
      }
      
      console.log(`📍 LIVE LOCATION: Active sessions count: ${this.activeSessions.size}`);
      console.log(`📍 LIVE LOCATION: Session details:`, JSON.stringify(session, null, 2));
      
      // Auto-expire session after duration
      setTimeout(() => {
        this.stopLiveSharing(sessionId);
      }, duration);
      
      return session;
    } catch (error) {
      console.error('❌ LIVE LOCATION: Error starting live sharing:', error);
      return null;
    }
  },
  
  // Stop live location sharing session
  async stopLiveSharing(sessionId) {
    try {
      const session = this.activeSessions.get(sessionId);
      if (session) {
        session.isActive = false;
        session.endTime = new Date();
        console.log(`🛑 LIVE LOCATION: Session ${sessionId} stopped in memory`);
        
        // Update database
        try {
          await db.stopLiveSession(sessionId);
          console.log(`💾 LIVE LOCATION: Session ${sessionId} stopped in database`);
        } catch (dbError) {
          console.error(`❌ LIVE LOCATION: Failed to update database:`, dbError);
        }
        
        // Emergency contact notifications removed for stop events
        
        return true;
      }
      return false;
    } catch (error) {
      console.error('❌ LIVE LOCATION: Error stopping live sharing:', error);
      return false;
    }
  },
  
  // Update location in active session
  async updateLocation(sessionId, location) {
    try {
      console.log(`📍 LIVE LOCATION: Attempting to update location for session ${sessionId}`);
      const session = this.activeSessions.get(sessionId);
      console.log(`📍 LIVE LOCATION: Session found: ${!!session}, isActive: ${session?.isActive}`);
      
      if (session && session.isActive) {
        const locationData = {
          latitude: location.latitude,
          longitude: location.longitude,
          timestamp: new Date(),
          address: location.address || 'Current Location'
        };
        
        // Update in memory
        session.lastLocation = locationData;
        console.log(`📍 LIVE LOCATION: Successfully updated location in memory for session ${sessionId}: ${location.latitude}, ${location.longitude}`);
        
        // Update database
        try {
          await db.updateLiveSession(sessionId, { lastLocation: locationData });
          console.log(`💾 LIVE LOCATION: Successfully updated location in database for session ${sessionId}`);
        } catch (dbError) {
          console.error(`❌ LIVE LOCATION: Failed to update database:`, dbError);
          // Continue with in-memory update even if database fails
        }
        
        return true;
      }
      
      console.error(`❌ LIVE LOCATION: Session not found or inactive: ${sessionId}`);
      return false;
    } catch (error) {
      console.error('❌ LIVE LOCATION: Error updating location:', error);
      return false;
    }
  },
  
  // Get active session by user ID (hybrid approach)
  async getActiveSession(userId) {
    console.log(`📍 LIVE LOCATION: Looking for active session for user ${userId}`);
    console.log(`📍 LIVE LOCATION: Total active sessions in memory: ${this.activeSessions.size}`);
    
    // First check in-memory sessions
    for (const [sessionId, session] of this.activeSessions) {
      console.log(`📍 LIVE LOCATION: Checking memory session ${sessionId} for user ${session.userId}, isActive: ${session.isActive}`);
      if (session.userId === userId && session.isActive) {
        console.log(`✅ LIVE LOCATION: Found active session in memory ${sessionId} for user ${userId}`);
        console.log(`📍 LIVE LOCATION: Session details:`, JSON.stringify(session, null, 2));
        return session;
      }
    }
    
    // If not found in memory, check database
    console.log(`📍 LIVE LOCATION: No active session in memory, checking database for user ${userId}`);
    try {
      const dbSessions = await db.getActiveLiveSessions(userId);
      console.log(`📍 LIVE LOCATION: Database returned ${dbSessions.length} sessions`);
      
      if (dbSessions.length > 0) {
        const session = dbSessions[0]; // Get the most recent active session
        console.log(`✅ LIVE LOCATION: Found active session in database ${session.id} for user ${userId}`);
        console.log(`📍 LIVE LOCATION: Database session details:`, JSON.stringify(session, null, 2));
        
        // Restore to memory for future fast access
        this.activeSessions.set(session.id, session);
        console.log(`💾 LIVE LOCATION: Restored session ${session.id} to memory from database`);
        
        return session;
      } else {
        console.log(`📍 LIVE LOCATION: No active sessions found in database for user ${userId}`);
      }
    } catch (dbError) {
      console.error(`❌ LIVE LOCATION: Error checking database:`, dbError);
    }
    
    console.log(`❌ LIVE LOCATION: No active session found for user ${userId}`);
    return null;
  },

  // Sync active sessions from database on startup
  async syncSessionsFromDatabase() {
    try {
      console.log(`🔄 LIVE LOCATION: Syncing active sessions from database...`);
      const activeSessions = await db.getActiveLiveSessions();
      
      for (const session of activeSessions) {
        this.activeSessions.set(session.id, session);
        console.log(`💾 LIVE LOCATION: Restored session ${session.id} to memory`);
      }
      
      console.log(`✅ LIVE LOCATION: Synced ${activeSessions.length} active sessions from database`);
    } catch (error) {
      console.error(`❌ LIVE LOCATION: Error syncing sessions from database:`, error);
    }
  },
  
  // Get session by session ID (hybrid approach)
  async getSession(sessionId) {
    console.log(`📍 LIVE LOCATION: Getting session ${sessionId}`);
    
    // First check in-memory sessions
    const memorySession = this.activeSessions.get(sessionId);
    if (memorySession) {
      console.log(`✅ LIVE LOCATION: Found session ${sessionId} in memory`);
      return memorySession;
    }
    
    // If not found in memory, check database
    console.log(`📍 LIVE LOCATION: Session ${sessionId} not in memory, checking database`);
    try {
      const dbSession = await db.getLiveSession(sessionId);
      if (dbSession) {
        console.log(`✅ LIVE LOCATION: Found session ${sessionId} in database`);
        
        // Restore to memory for future fast access
        this.activeSessions.set(sessionId, dbSession);
        console.log(`💾 LIVE LOCATION: Restored session ${sessionId} to memory from database`);
        
        return dbSession;
      }
    } catch (dbError) {
      console.error(`❌ LIVE LOCATION: Error checking database for session ${sessionId}:`, dbError);
    }
    
    console.log(`❌ LIVE LOCATION: Session ${sessionId} not found in memory or database`);
    return null;
  },
  
  // Notify emergency contacts about live sharing
  async notifySharingStarted(session, emergencyContacts) {
    try {
      console.log(`📱 LIVE LOCATION: Notifying ${emergencyContacts.length} emergency contacts`);
      
      for (const contact of emergencyContacts) {
        if (contact.phone && contact.phone !== '[ENCRYPTED]') {
          const message = `🚨 LIVE LOCATION SHARING STARTED 🚨\n\n${session.userId} is now sharing their live location with you.\n\n📍 View live location: ${session.shareUrl}\n\n⏰ Session expires: ${session.endTime.toLocaleString()}\n\n-SafeHER`;
          
          try {
            await twilioClient.messages.create({
              body: message,
              from: TWILIO_PHONE_NUMBER,
              to: contact.phone
            });
            console.log(`✅ LIVE LOCATION: SMS sent to ${contact.phone}`);
          } catch (smsError) {
            console.error(`❌ LIVE LOCATION: SMS failed for ${contact.phone}:`, smsError.message);
          }
        }
      }
    } catch (error) {
      console.error('❌ LIVE LOCATION: Error notifying contacts:', error);
    }
  },
  
  // Clear all live location sessions
  async clearAllSessions() {
    try {
      console.log(`🧹 LIVE LOCATION: Clearing all active sessions`);
      
      // Clear in-memory sessions
      const memoryCount = this.activeSessions.size;
      this.activeSessions.clear();
      console.log(`🧹 LIVE LOCATION: Cleared ${memoryCount} sessions from memory`);
      
      // Clear database sessions
      await db.clearAllLiveSessions();
      console.log(`🧹 LIVE LOCATION: Cleared all sessions from database`);
      
      return {
        success: true,
        message: `Cleared ${memoryCount} active sessions`,
        clearedCount: memoryCount
      };
    } catch (error) {
      console.error('❌ LIVE LOCATION: Error clearing sessions:', error);
      return {
        success: false,
        error: 'Failed to clear sessions'
      };
    }
  }
  
};

// Live Location Sharing API Endpoints
app.post('/api/live-location/start', async (req, res) => {
  const { userId, duration, updateInterval } = req.body;
  
  console.log(`📍 LIVE LOCATION: Start endpoint called with body:`, JSON.stringify(req.body));
  
  if (!userId) {
    console.error('❌ LIVE LOCATION: No userId provided in request');
    return res.status(400).json({ error: 'User ID is required' });
  }
  
  try {
    console.log(`📍 LIVE LOCATION: Start request from user ${userId} with ${updateInterval || 30000}ms interval`);
    
    // Check if user already has an active session
    const existingSession = await liveLocationSharing.getActiveSession(userId);
    if (existingSession) {
      console.log(`📍 LIVE LOCATION: User ${userId} already has active session`);
      return res.json({
        success: true,
        message: 'Live location sharing already active',
        session: existingSession
      });
    }
    
    // Start new live sharing session
    console.log(`📍 LIVE LOCATION: Starting new session for user ${userId}`);
    const session = await liveLocationSharing.startLiveSharing(userId, duration || 3600000, updateInterval || 30000);
    if (!session) {
      console.error(`❌ LIVE LOCATION: Failed to create session for user ${userId}`);
      return res.status(500).json({ error: 'Failed to start live location sharing' });
    }
    
    // Get emergency contacts to notify
    const emergencyContacts = await db.getEmergencyContacts(userId);
    console.log(`📍 LIVE LOCATION: Found ${emergencyContacts.length} emergency contacts for user ${userId}`);
    
    // Notify emergency contacts
    console.log('📍 LIVE LOCATION: Notifying emergency contacts', JSON.stringify(session));
    await liveLocationSharing.notifySharingStarted(session, emergencyContacts);
    
    console.log(`✅ LIVE LOCATION: Successfully started session for user ${userId}`);
    res.json({
      success: true,
      message: 'Live location sharing started',
      session: session,
      emergencyContacts: emergencyContacts.length
    });
  } catch (error) {
    console.error('❌ LIVE LOCATION: Start error:', error);
    res.status(500).json({ error: 'Failed to start live location sharing' });
  }
});

app.post('/api/live-location/stop', async (req, res) => {
  const { userId } = req.body;
  
  if (!userId) {
    return res.status(400).json({ error: 'User ID is required' });
  }
  
  try {
    console.log(`📍 LIVE LOCATION: Stop request from user ${userId}`);
    
    // Find active session for user
    const session = await liveLocationSharing.getActiveSession(userId);
    if (!session) {
      return res.status(404).json({ error: 'No active live location session found' });
    }
    
    // Stop the session
    try {
      const stopped = await liveLocationSharing.stopLiveSharing(session.id);
      if (!stopped) {
        console.error('❌ LIVE LOCATION: stopLiveSharing returned false');
        return res.status(500).json({ error: 'Failed to stop live location sharing' });
      }
    } catch (stopError) {
      console.error('❌ LIVE LOCATION: Error in stopLiveSharing:', stopError);
      return res.status(500).json({ error: 'Failed to stop live location sharing' });
    }
    
    res.json({
      success: true,
      message: 'Live location sharing stopped',
      session: session
    });
  } catch (error) {
    console.error('❌ LIVE LOCATION: Stop error:', error);
    res.status(500).json({ error: 'Failed to stop live location sharing' });
  }
});

app.post('/api/live-location/update', async (req, res) => {
  const { userId, latitude, longitude, address } = req.body;
  
  console.log(`📍 LIVE LOCATION: Update request received`);
  console.log(`📍 LIVE LOCATION: User ID: ${userId}`);
  console.log(`📍 LIVE LOCATION: Location: ${latitude}, ${longitude}`);
  console.log(`📍 LIVE LOCATION: Address: ${address}`);
  
  if (!userId || !latitude || !longitude) {
    console.error(`❌ LIVE LOCATION: Missing required fields - userId: ${!!userId}, latitude: ${!!latitude}, longitude: ${!!longitude}`);
    return res.status(400).json({ error: 'User ID, latitude, and longitude are required' });
  }
  
  try {
    console.log(`📍 LIVE LOCATION: Update request from user ${userId}`);
    
    // Find active session for user
    const session = await liveLocationSharing.getActiveSession(userId);
    console.log(`📍 LIVE LOCATION: Session found: ${!!session}, ID: ${session?.id}, isActive: ${session?.isActive}`);
    
    if (!session) {
      console.error(`❌ LIVE LOCATION: No active session found for user ${userId}`);
      return res.status(404).json({ error: 'No active live location session found' });
    }
    
    // Update location in session
    console.log(`📍 LIVE LOCATION: Updating session ${session.id} with location ${latitude}, ${longitude}`);
    const updated = await liveLocationSharing.updateLocation(session.id, {
      latitude: parseFloat(latitude),
      longitude: parseFloat(longitude),
      address: address || 'Current Location'
    });
    
    if (!updated) {
      console.error(`❌ LIVE LOCATION: Failed to update location for session ${session.id}`);
      return res.status(500).json({ error: 'Failed to update live location' });
    }
    
    console.log(`✅ LIVE LOCATION: Successfully updated location for session ${session.id}`);
    
    res.json({
      success: true,
      message: 'Live location updated',
      location: {
        latitude: parseFloat(latitude),
        longitude: parseFloat(longitude),
        address: address || 'Current Location',
        timestamp: new Date()
      }
    });
  } catch (error) {
    console.error('❌ LIVE LOCATION: Update error:', error);
    res.status(500).json({ error: 'Failed to update live location' });
  }
});

app.get('/api/live-location/status/:userId', async (req, res) => {
  const { userId } = req.params;
  
  try {
    const session = await liveLocationSharing.getActiveSession(userId);
    
    console.log(`📍 LIVE LOCATION: Status check result:`, {
      session: session,
      hasId: !!session?.id,
      hasUserId: !!session?.userId,
      isActive: session?.isActive
    });
    
    if (session && session.id && session.userId && session.isActive) {
      res.json({
        success: true,
        isActive: true,
        session: session
      });
    } else {
      console.log(`📍 LIVE LOCATION: Invalid or inactive session:`, session);
      res.json({
        success: true,
        isActive: false,
        message: 'No active live location session'
      });
    }
  } catch (error) {
    console.error('❌ LIVE LOCATION: Status error:', error);
    res.status(500).json({ error: 'Failed to get live location status' });
  }
});

// Public endpoint for emergency contacts to view live location
app.get('/live-location/:sessionId', async (req, res) => {
  const { sessionId } = req.params;
  
  try {
    const session = await liveLocationSharing.getSession(sessionId);
    
    console.log(`📍 LIVE LOCATION: Public view request for session ${sessionId}`);
    console.log(`📍 LIVE LOCATION: Session exists: ${!!session}, isActive: ${session?.isActive}, lastLocation: ${!!session?.lastLocation}`);
    console.log(`📍 LIVE LOCATION: Session details:`, session ? {
      id: session.id,
      userId: session.userId,
      isActive: session.isActive,
      lastLocation: session.lastLocation,
      startTime: session.startTime,
      endTime: session.endTime
    } : 'No session found');
    
    if (!session || !session.isActive) {
      return res.status(404).send(`
        <html>
          <head><title>Live Location Not Available</title></head>
          <body style="font-family: Arial, sans-serif; text-align: center; padding: 50px;">
            <h1>🚨 Live Location Not Available</h1>
            <p>This live location session has expired or is no longer active.</p>
            <p>Please contact the person directly for their current location.</p>
          </body>
        </html>
      `);
    }
    
    // Generate HTML page with live location using HERE Maps JavaScript API
    const hereApiKey = process.env.HERE_API_KEY || 'o3TzQ3NHmXLNvJZM1KxgKlesPuGBid-J0s_GF1oXmn8';
    const html = `
      <html>
        <head>
          <title>Live Location - SafeHER</title>
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <link rel="stylesheet" type="text/css" href="https://js.api.here.com/v3/3.1/mapsjs-ui.css" />
          <script type="text/javascript" src="https://js.api.here.com/v3/3.1/mapsjs-core.js"></script>
          <script type="text/javascript" src="https://js.api.here.com/v3/3.1/mapsjs-service.js"></script>
          <script type="text/javascript" src="https://js.api.here.com/v3/3.1/mapsjs-ui.js"></script>
          <script type="text/javascript" src="https://js.api.here.com/v3/3.1/mapsjs-mapevents.js"></script>
          <style>
            body { font-family: Arial, sans-serif; margin: 0; padding: 20px; background: #f5f5f5; }
            .header { background: linear-gradient(135deg, #e74c3c, #c0392b); color: white; padding: 20px; text-align: center; border-radius: 15px; margin-bottom: 20px; box-shadow: 0 4px 6px rgba(0,0,0,0.1); }
            .info { background: white; padding: 20px; border-radius: 15px; margin-bottom: 20px; box-shadow: 0 2px 4px rgba(0,0,0,0.1); }
            .map { height: 400px; border-radius: 15px; border: 2px solid #ddd; box-shadow: 0 4px 8px rgba(0,0,0,0.1); }
            .status { text-align: center; margin-top: 20px; }
            .refresh-btn { background: linear-gradient(135deg, #3498db, #2980b9); color: white; padding: 12px 24px; border: none; border-radius: 25px; cursor: pointer; font-size: 14px; font-weight: 600; box-shadow: 0 2px 4px rgba(0,0,0,0.2); transition: all 0.3s ease; }
            .refresh-btn:hover { transform: translateY(-2px); box-shadow: 0 4px 8px rgba(0,0,0,0.3); }
            .location-info { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-top: 15px; }
            .location-item { background: #f8f9fa; padding: 10px; border-radius: 8px; }
            .location-item strong { color: #2c3e50; }
            .warning { background: #fff3cd; border: 1px solid #ffeaa7; color: #856404; padding: 10px; border-radius: 8px; margin-top: 10px; }
            .success { background: #d4edda; border: 1px solid #c3e6cb; color: #155724; padding: 10px; border-radius: 8px; margin-top: 10px; }
            .map-link { color: #3498db; text-decoration: none; font-weight: 600; }
            .map-link:hover { text-decoration: underline; }
          </style>
        </head>
        <body>
          <div class="header">
            <h1>🚨 Live Location Sharing</h1>
            <p>Real-time location tracking via SafeHER</p>
          </div>
          
          <div class="info">
            <h3>📍 Current Location</h3>
            <div class="location-info">
              <div class="location-item">
                <strong>Latitude:</strong><br>
                ${session.lastLocation ? session.lastLocation.latitude.toFixed(6) : 'N/A'}
              </div>
              <div class="location-item">
                <strong>Longitude:</strong><br>
                ${session.lastLocation ? session.lastLocation.longitude.toFixed(6) : 'N/A'}
              </div>
              <div class="location-item">
                <strong>Last Updated:</strong><br>
                ${session.lastLocation ? new Date(session.lastLocation.timestamp).toLocaleString() : 'N/A'}
              </div>
              <div class="location-item">
                <strong>Session Expires:</strong><br>
                ${session.endTime.toLocaleString()}
              </div>
            </div>
            ${session.lastLocation ? 
              '<div class="success">✅ Location data is available and being tracked</div>' : 
              '<div class="warning">⚠️ Waiting for location data... The user needs to open the mobile app and share their location.</div>'
            }
            ${session.lastLocation ? 
              `<p style="margin-top: 10px;"><a href="https://wego.here.com/directions/drive/mylocation/${session.lastLocation.latitude},${session.lastLocation.longitude}" target="_blank" class="map-link">🗺️ View on HERE WeGo</a></p>` : 
              ''
            }
          </div>
          
          <div id="map" class="map"></div>
          
          <div class="status">
            <button class="refresh-btn" onclick="location.reload()">🔄 Refresh Location</button>
            <p style="margin-top: 15px; color: #666; font-size: 14px;">This page automatically updates every 30 seconds</p>
          </div>
          
          <script>
            function initMap() {
              // Initialize HERE Maps platform
              const platform = new H.service.Platform({
                apikey: '${hereApiKey}'
              });
              
              // Get default map layers
              const defaultLayers = platform.createDefaultLayers();
              
              // Default location (Bengaluru) if no location data
              const defaultLocation = { lat: 12.9716, lng: 77.5946 };
              const userLocation = ${session.lastLocation ? 
                `{ lat: ${session.lastLocation.latitude}, lng: ${session.lastLocation.longitude} }` : 
                'defaultLocation'
              };
              
              // Initialize map
              const map = new H.Map(
                document.getElementById('map'),
                defaultLayers.vector.normal.map,
                {
                  zoom: 15,
                  center: userLocation
                }
              );
              
              // Add behavior for map interactions
              const behavior = new H.mapevents.Behavior(new H.mapevents.MapEvents(map));
              
              // Add UI controls
              const ui = H.ui.UI.createDefault(map, defaultLayers);
              
              // Add marker for user location
              if (${session.lastLocation ? 'true' : 'false'}) {
                const marker = new H.map.Marker(userLocation);
                map.addObject(marker);
                
                // Add info bubble
                const bubble = new H.ui.InfoBubble(userLocation, {
                  content: '<div style="padding: 10px;"><strong>🚨 Live Location</strong><br>Real-time position<br><small>Lat: ${session.lastLocation ? session.lastLocation.latitude.toFixed(6) : 'N/A'}<br>Lng: ${session.lastLocation ? session.lastLocation.longitude.toFixed(6) : 'N/A'}</small></div>'
                });
                map.addObject(bubble);
                
                // Add accuracy circle
                const circle = new H.map.Circle(userLocation, 100);
                circle.setStyle({
                  fillColor: 'rgba(231, 76, 60, 0.2)',
                  strokeColor: '#e74c3c',
                  lineWidth: 2
                });
                map.addObject(circle);
              } else {
                // Show default location with message
                const marker = new H.map.Marker(defaultLocation);
                map.addObject(marker);
                
                const bubble = new H.ui.InfoBubble(defaultLocation, {
                  content: '<div style="padding: 10px;"><strong>📍 Default Location</strong><br>Waiting for location data...</div>'
                });
                map.addObject(bubble);
              }
              
              // Resize map when window resizes
              window.addEventListener('resize', () => map.getViewPort().resize());
            }
            
            // Initialize map when page loads
            window.addEventListener('load', initMap);
            
            // Auto-refresh every 30 seconds
            setTimeout(() => location.reload(), 30000);
          </script>
        </body>
      </html>
    `;
    
    res.send(html);
  } catch (error) {
    console.error('❌ LIVE LOCATION: Public view error:', error);
    res.status(500).send('Error loading live location');
  }
});

// ==================== GOVERNMENT API INTEGRATION ====================

// Government Emergency Services API Integration
const governmentAPI = {
  // Mock implementation for government emergency alerts
  // In production, this would integrate with real government APIs like:
  // - NCRB (National Crime Records Bureau) API
  // - Local Police Department APIs
  // - Emergency Services APIs
  
  async getEmergencyAlerts(lat, lng, radius = 10000) {
    try {
      console.log(`🏛️ GOVERNMENT API: Fetching emergency alerts for ${lat}, ${lng}`);
      
      // Mock emergency alerts - replace with real API calls
      const mockAlerts = [
        {
          id: 'gov_alert_001',
          type: 'emergency_broadcast',
          severity: 'high',
          title: 'Emergency Alert - Area Safety Notice',
          description: 'Emergency services are responding to an incident in your area. Please avoid the affected zone.',
          location: { lat: lat + 0.001, lng: lng + 0.001 },
          radius: 1000,
          timestamp: new Date().toISOString(),
          source: 'Government Emergency Services',
          action: 'avoid_area'
        },
        {
          id: 'gov_alert_002',
          type: 'traffic_advisory',
          severity: 'medium',
          title: 'Traffic Advisory - Road Closure',
          description: 'Main road closed due to emergency work. Use alternative routes.',
          location: { lat: lat - 0.002, lng: lng - 0.002 },
          radius: 2000,
          timestamp: new Date().toISOString(),
          source: 'Traffic Control Center',
          action: 'use_alternative_route'
        }
      ];
      
      // Filter alerts within radius
      const nearbyAlerts = mockAlerts.filter(alert => {
        const distance = calculateDistance(lat, lng, alert.location.lat, alert.location.lng);
        return distance <= radius;
      });
      
      console.log(`🏛️ GOVERNMENT API: Found ${nearbyAlerts.length} emergency alerts`);
      return nearbyAlerts;
      
    } catch (error) {
      console.error('Government API error:', error);
      return [];
    }
  },
  
  async getCrimeStatistics(area) {
    try {
      console.log(`🏛️ GOVERNMENT API: Fetching crime statistics for ${area}`);
      
      // Mock crime statistics - replace with real NCRB API
      const mockStats = {
        area: area,
        totalCrimes: 45,
        violentCrimes: 12,
        propertyCrimes: 28,
        otherCrimes: 5,
        safetyIndex: 75, // 0-100 scale
        lastUpdated: new Date().toISOString(),
        source: 'NCRB Database'
      };
      
      console.log(`🏛️ GOVERNMENT API: Crime statistics loaded for ${area}`);
      return mockStats;
      
    } catch (error) {
      console.error('Government crime statistics API error:', error);
      return null;
    }
  },
  
  async reportEmergencyIncident(incidentData) {
    try {
      console.log(`🏛️ GOVERNMENT API: Reporting emergency incident`);
      console.log(`🏛️ Incident Type: ${incidentData.type}`);
      console.log(`🏛️ Location: ${incidentData.latitude}, ${incidentData.longitude}`);
      
      // Mock incident reporting - replace with real emergency services API
      const reportId = `GOV_REPORT_${Date.now()}`;
      
      const report = {
        id: reportId,
        type: incidentData.type,
        location: {
          latitude: incidentData.latitude,
          longitude: incidentData.longitude
        },
        description: incidentData.description,
        severity: incidentData.severity || 'medium',
        timestamp: new Date().toISOString(),
        status: 'received',
        source: 'SafeHER App',
        assignedTo: 'Emergency Response Team'
      };
      
      console.log(`🏛️ GOVERNMENT API: Incident report submitted: ${reportId}`);
      return report;
      
    } catch (error) {
      console.error('Government incident reporting API error:', error);
      return null;
    }
  },
  
  // Helper function to calculate distance
  calculateDistance(lat1, lon1, lat2, lon2) {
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
  }
};

// Government API Endpoints
app.get('/api/government/emergency-alerts', async (req, res) => {
  const { lat, lng, radius } = req.query;
  
  if (!lat || !lng) {
    return res.status(400).json({ error: 'Latitude and longitude are required' });
  }

  try {
    console.log(`🏛️ GOVERNMENT API: Emergency alerts request for ${lat}, ${lng}`);
    const alerts = await governmentAPI.getEmergencyAlerts(
      parseFloat(lat), 
      parseFloat(lng), 
      radius ? parseInt(radius) : 10000
    );
    
    res.json({
      success: true,
      alerts: alerts,
      totalFound: alerts.length,
      searchRadius: radius || 10000
    });
  } catch (error) {
    console.error('❌ Government emergency alerts error:', error);
    res.status(500).json({ error: 'Failed to fetch emergency alerts' });
  }
});

app.get('/api/government/crime-statistics', async (req, res) => {
  const { area } = req.query;
  
  if (!area) {
    return res.status(400).json({ error: 'Area parameter is required' });
  }

  try {
    console.log(`🏛️ GOVERNMENT API: Crime statistics request for ${area}`);
    const stats = await governmentAPI.getCrimeStatistics(area);
    
    if (stats) {
      res.json({
        success: true,
        statistics: stats
      });
    } else {
      res.status(404).json({ error: 'Crime statistics not found for this area' });
    }
  } catch (error) {
    console.error('❌ Government crime statistics error:', error);
    res.status(500).json({ error: 'Failed to fetch crime statistics' });
  }
});

app.post('/api/government/report-incident', async (req, res) => {
  const { type, latitude, longitude, description, severity } = req.body;
  
  if (!type || !latitude || !longitude) {
    return res.status(400).json({ error: 'Type, latitude, and longitude are required' });
  }

  try {
    console.log(`🏛️ GOVERNMENT API: Incident report submission`);
    const report = await governmentAPI.reportEmergencyIncident({
      type,
      latitude: parseFloat(latitude),
      longitude: parseFloat(longitude),
      description: description || 'Incident reported via SafeHER app',
      severity: severity || 'medium'
    });
    
    if (report) {
      res.json({
        success: true,
        report: report,
        message: 'Incident report submitted to emergency services'
      });
    } else {
      res.status(500).json({ error: 'Failed to submit incident report' });
    }
  } catch (error) {
    console.error('❌ Government incident reporting error:', error);
    res.status(500).json({ error: 'Failed to submit incident report' });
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

    // Check for high-crime areas from heatmap data
    const heatmapDangerZones = await checkHeatmapDangerZones(latitude, longitude);
    const allNearbyDangerZones = [...nearbyDangerZones, ...heatmapDangerZones];

    // Send danger zone notifications
    if (allNearbyDangerZones.length > 0) {
      await sendDangerZoneNotifications(userId, allNearbyDangerZones, latitude, longitude);
    }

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
      dangerZoneAlerts: allNearbyDangerZones.map(zone => ({
        zoneId: zone.id,
        zoneName: zone.name,
        zoneType: zone.type,
        severity: zone.severity,
        distance: Math.round(calculateDistance(latitude, longitude, zone.latitude, zone.longitude)),
        description: zone.description,
        latitude: zone.latitude,
        longitude: zone.longitude,
        safetyScore: zone.safetyScore,
        dominantCrimeType: zone.dominantCrimeType,
        source: zone.source || 'database'
      })),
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
    
    server.listen(PORT, '0.0.0.0', () => {
      console.log(`🚀 Women Safety App server running on port ${PORT}`);
      console.log(`📱 API endpoints available at http://localhost:${PORT}/api`);
      console.log(`📱 API endpoints available at http://192.168.1.9:${PORT}/api`);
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
