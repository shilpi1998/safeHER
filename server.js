const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const http = require('http');
const socketIo = require('socket.io');
const { v4: uuidv4 } = require('uuid');
const twilio = require('twilio');
const Database = require('./database'); // Added SQLite database

// Load environment variables
dotenv.config();

// Initialize database
const db = new Database();

// Initialize Twilio client
const twilioClient = twilio(
  process.env.TWILIO_ACCOUNT_SID || '',
  process.env.TWILIO_AUTH_TOKEN || '56e9a233bda52b393a3c970d5f5ab9d5'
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

    // Get user geofences from database
    const userGeofences = await db.getGeofences(userId);
    const geofenceAlerts = [];

    userGeofences.forEach(geofence => {
      const distance = calculateDistance(latitude, longitude, geofence.latitude, geofence.longitude);
      if (distance <= geofence.radius) {
        geofenceAlerts.push({
          geofenceId: geofence.id,
          geofenceName: geofence.name,
          type: 'safe_zone',
          alertType: 'entry'
        });
      }
    });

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

  try {
    const geofence = {
      name,
      latitude: center.latitude,
      longitude: center.longitude,
      radius
    };

    const savedGeofence = await db.addGeofence(userId, geofence);
    console.log(`📍 Geofence created in database: ${savedGeofence.id}`);

    res.json({
      message: 'Geofence created successfully',
      geofence: savedGeofence
    });
  } catch (error) {
    console.error('❌ Create geofence error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get user geofences
app.get('/api/geofence/list/:userId', async (req, res) => {
  const { userId } = req.params;
  
  try {
    const userGeofences = await db.getGeofences(userId);
    res.json({ geofences: userGeofences });
  } catch (error) {
    console.error('❌ Get geofences error:', error);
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
    const heatmapData = nearbyCrimes.map(crime => ({
      lat: crime.latitude,
      lng: crime.longitude,
      weight: crime.severity === 'high' ? 3 : crime.severity === 'medium' ? 2 : 1,
      crimeType: crime.crime_type,
      timestamp: crime.timestamp
    }));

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
