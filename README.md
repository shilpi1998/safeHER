# 🚨 Women Safety App - Complete Hackathon Project

## 🎯 **Project Overview**

A comprehensive women safety application using location technology, featuring GPS tracking, emergency alerts, geofencing, danger zone detection, and real-time SMS notifications.

### **Key Features:**
- ✅ **GPS Location Tracking** - Real-time location monitoring
- ✅ **Emergency SOS** - One-tap emergency alert with SMS notifications
- ✅ **Emergency Contacts** - Manage and sync emergency contacts
- ✅ **Danger Zone Alerts** - Get notified about high-risk areas
- ✅ **Crime Reporting** - Report incidents with location data
- ✅ **Geofencing** - Create safe zones and get alerts
- ✅ **Real-time Dashboard** - Admin panel for monitoring
- ✅ **Mobile App** - React Native app for iOS/Android
- ✅ **SQLite Database** - Persistent data storage
- ✅ **Twilio SMS** - Emergency contact notifications

---

## 🚀 **Quick Start**

### **1. Install Dependencies:**
```bash
# Install all dependencies
npm run install-all

# Or install individually
npm install                    # Backend
cd client && npm install       # Web client
cd mobile && npm install       # Mobile app
cd admin-dashboard && npm install  # Admin dashboard
```

### **2. Start the Application:**
```bash
# Start backend server
npm start

# In separate terminals:
npm run client      # Web client (port 3000)
npm run mobile      # Mobile app (Expo)
npm run admin       # Admin dashboard (port 3001)
```

### **3. Access the Application:**
- **Backend API**: http://localhost:5000/api
- **Web Client**: http://localhost:3000
- **Admin Dashboard**: http://localhost:3001
- **Mobile App**: Scan QR code with Expo Go

---

## 🗄️ **Database Setup**

### **SQLite Database:**
The app uses SQLite for persistent storage. Database file: `women_safety.db`

### **Database Schema:**
- **users** - User accounts and profiles
- **emergency_contacts** - Emergency contact information
- **locations** - User location history
- **emergency_alerts** - SOS alerts and emergency events
- **crime_reports** - Crime incident reports
- **geofences** - User-defined safe zones
- **danger_zones** - Known dangerous areas

### **Database Operations:**
```bash
# Access database directly
sqlite3 women_safety.db

# Show all tables
.tables

# Show users
SELECT * FROM users;

# Show emergency contacts
SELECT * FROM emergency_contacts;

# Exit
.quit
```

---

## 📱 **Mobile App Setup**

### **Requirements:**
- Node.js v20+
- Expo CLI
- Expo Go app on your phone

### **Start Mobile App:**
```bash
cd mobile
npm start
```

### **Features:**
- **Mobile Login** - Login with phone number
- **Emergency Contacts** - Add/edit/delete contacts
- **SOS Button** - Trigger emergency alert
- **Location Tracking** - Real-time location updates
- **Crime Reporting** - Report incidents
- **Geofencing** - Create safe zones

### **Testing:**
1. **Login**: Use mobile login with any phone number
2. **Add Contacts**: Add emergency contacts with real phone numbers
3. **SOS Test**: Trigger SOS alert (sends SMS to contacts)
4. **Location**: Allow location permissions for tracking

---

## 🔧 **API Endpoints**

### **Authentication:**
- `POST /api/auth/mobile-login` - Mobile number login
- `GET /api/user/:userId/emergency-contacts` - Get emergency contacts
- `POST /api/user/emergency-contacts` - Update emergency contacts

### **Emergency:**
- `POST /api/emergency/sos` - Trigger SOS alert
- `GET /api/emergency/alerts` - Get emergency alerts

### **Location:**
- `POST /api/location/update` - Update user location
- `GET /api/location/history` - Get location history

### **Crime Reporting:**
- `POST /api/crime/report` - Report crime incident
- `GET /api/crime/heatmap` - Get crime heatmap data

### **Geofencing:**
- `POST /api/geofence/create` - Create geofence
- `GET /api/geofence/list/:userId` - Get user geofences

### **Admin:**
- `GET /api/admin/stats` - Get dashboard statistics
- `GET /api/admin/alerts` - Get all emergency alerts
- `GET /api/admin/crime-reports` - Get all crime reports

---

## 📱 **SMS Integration (Twilio)**

### **Setup:**
1. Create Twilio account
2. Get Account SID and Auth Token
3. Purchase phone number
4. Set environment variables:

```bash
export TWILIO_ACCOUNT_SID="your_account_sid"
export TWILIO_AUTH_TOKEN="your_auth_token"
export TWILIO_PHONE_NUMBER="+1234567890"
```

### **SMS Optimization:**
- **Character Limit**: Under 160 characters (single SMS segment)
- **Message Format**: Optimized for free account limits
- **Fallback**: Ultra-short version if needed

### **SMS Message Example:**
```
🚨 EMERGENCY 🚨
Sarah Johnson needs help!
Location: 37.785, -122.406
Time: 4:35:09 PM
-SafeHer
```

---

## 🎯 **Testing the Application**

### **1. Test User Creation:**
```bash
curl -X POST http://localhost:5000/api/auth/mobile-login \
  -H "Content-Type: application/json" \
  -d '{"phone": "+15551234567", "name": "Test User"}'
```

### **2. Test Emergency Contacts:**
```bash
curl -X POST http://localhost:5000/api/user/emergency-contacts \
  -H "Content-Type: application/json" \
  -d '{"userId": "demo-user-1", "emergencyContacts": [{"name": "Mom", "phone": "+15551234567", "relationship": "Family"}]}'
```

### **3. Test SOS Alert:**
```bash
curl -X POST http://localhost:5000/api/emergency/sos \
  -H "Content-Type: application/json" \
  -d '{"userId": "demo-user-1", "latitude": 37.7749, "longitude": -122.4194, "message": "Test SOS"}'
```

### **4. Test Admin Stats:**
```bash
curl http://localhost:5000/api/admin/stats
```

---

## 🛠️ **Development**

### **Project Structure:**
```
HEREhackathon/
├── server.js              # Main backend server
├── database.js            # SQLite database operations
├── package.json           # Backend dependencies
├── women_safety.db        # SQLite database file
├── client/                # React web client
│   ├── src/
│   ├── public/
│   └── package.json
├── mobile/                # React Native mobile app
│   ├── App.js
│   ├── package.json
│   └── app.json
└── admin-dashboard/       # React admin dashboard
    ├── src/
    ├── public/
    └── package.json
```

### **Key Technologies:**
- **Backend**: Node.js, Express, SQLite3, Socket.io
- **Frontend**: React, React Native, Expo
- **Database**: SQLite with comprehensive schema
- **Real-time**: Socket.io for live updates
- **SMS**: Twilio integration
- **Location**: GPS tracking and geofencing

### **Environment Variables:**

Create a `.env` file in the project root (copy from `env.example`):

```bash
# Copy the example file
cp env.example .env

# Edit with your credentials
nano .env
```

Add your credentials:

```bash
# Server Configuration
PORT=5000
NODE_ENV=development

# Twilio SMS Configuration (for emergency notifications)
# Get your credentials from: https://www.twilio.com/console
TWILIO_ACCOUNT_SID=your_twilio_account_sid_here
TWILIO_AUTH_TOKEN=your_twilio_auth_token_here
TWILIO_PHONE_NUMBER=your_twilio_phone_number_here

# HERE API Configuration
# Get your API key from: https://platform.here.com/admin/apps
# Documentation: https://www.here.com/docs/bundle/identity-and-access-management-developer-guide/page/topics/plat-using-apikeys.html
HERE_API_KEY=your_here_api_key_here

# Database Configuration
DB_PATH=./women_safety.db
```

### **HERE API Setup:**

Following [HERE's official documentation](https://www.here.com/docs/bundle/identity-and-access-management-developer-guide/page/topics/plat-using-apikeys.html):

1. **Create HERE Account**
   - Visit [HERE Platform](https://platform.here.com/)
   - Sign up for a free account (250,000 free transactions/month)

2. **Generate API Key**
   - Go to [HERE Platform Admin](https://platform.here.com/admin/apps)
   - Click "Create App" or select existing app
   - Navigate to "Credentials" → "Create API Key"
   - Enable required services:
     - ✅ Geocoding & Search API
     - ✅ Routing API
     - ✅ Traffic API
     - ✅ Weather API
     - ✅ Map Tile API

3. **Add to Environment**
   - Copy your API key
   - Add to `.env` file: `HERE_API_KEY=your_key_here`
   - **Never commit API keys to Git!**

For detailed HERE API integration, see [HERE_API_INTEGRATION.md](./HERE_API_INTEGRATION.md)

---

## 📊 **Features Breakdown**

### **Core Safety Features:**
1. **Emergency SOS** - One-tap emergency alert
2. **Location Tracking** - Real-time GPS monitoring
3. **Emergency Contacts** - SMS notifications to contacts
4. **Danger Zone Detection** - Alert when entering high-risk areas
5. **Crime Reporting** - Report incidents with location
6. **Geofencing** - Create safe zones and get alerts

### **Technical Features:**
1. **Real-time Updates** - Socket.io for live data
2. **Persistent Storage** - SQLite database
3. **Mobile App** - React Native with Expo
4. **Admin Dashboard** - Monitor all activities
5. **SMS Integration** - Twilio emergency notifications
6. **Location Services** - GPS tracking and geofencing

### **User Experience:**
1. **Mobile Login** - Simple phone number login
2. **Contact Management** - Easy add/edit/delete contacts
3. **One-tap SOS** - Quick emergency alert
4. **Real-time Alerts** - Instant notifications
5. **Location History** - Track movement patterns
6. **Crime Heatmap** - Visual crime data

---

## 🚨 **Emergency Flow**

### **SOS Alert Process:**
1. **User triggers SOS** - Tap SOS button in mobile app
2. **Location captured** - Get current GPS coordinates
3. **Alert created** - Save to database
4. **Contacts notified** - Send SMS to emergency contacts
5. **Real-time update** - Broadcast to admin dashboard
6. **Response tracking** - Monitor alert status

### **SMS Notification:**
- **Recipients**: All emergency contacts
- **Content**: User name, location, time, emergency message
- **Format**: Optimized for single SMS segment
- **Delivery**: Real-time via Twilio

---

## 🔒 **Security & Privacy**

### **Data Protection:**
- **Location Data**: Encrypted and stored securely
- **User Information**: Protected with proper validation
- **Emergency Contacts**: Only accessible to user
- **SMS Privacy**: Only sent to user-added contacts

### **Access Control:**
- **User Authentication**: Mobile number-based login
- **Contact Management**: User controls their contacts
- **Admin Access**: Separate admin dashboard
- **API Security**: Proper error handling and validation

---

## 📈 **Performance & Scalability**

### **Database Optimization:**
- **Indexed Queries**: Fast lookups with proper indexing
- **Connection Pooling**: Efficient database connections
- **Query Optimization**: Optimized SQL queries
- **Data Archiving**: Historical data management

### **Real-time Performance:**
- **Socket.io**: Efficient real-time communication
- **Event-driven**: Asynchronous processing
- **Caching**: Reduced database load
- **Error Handling**: Graceful failure management

---

## 🎉 **Demo Scenarios**

### **Scenario 1: Emergency Alert**
1. User opens mobile app
2. Adds emergency contact: "Mom (+1234567890)"
3. Triggers SOS alert
4. SMS sent to Mom with location and time
5. Admin dashboard shows active alert

### **Scenario 2: Danger Zone Detection**
1. User enters high-risk area
2. App detects danger zone
3. Sends alert to user
4. Suggests safer route
5. Logs incident in database

### **Scenario 3: Crime Reporting**
1. User witnesses incident
2. Reports crime with location
3. Data added to heatmap
4. Other users warned about area
5. Admin reviews report

---

## 🛠️ **Troubleshooting**

### **Common Issues:**

#### **Database Connection:**
```bash
# Check database file
ls -la women_safety.db

# Reset database
rm women_safety.db
npm start
```

#### **Port Conflicts:**
```bash
# Kill processes on ports
lsof -ti:5000 | xargs kill -9
lsof -ti:3000 | xargs kill -9
lsof -ti:3001 | xargs kill -9
```

#### **Mobile App Issues:**
```bash
# Clear Expo cache
expo r -c

# Reset mobile app
cd mobile
rm -rf node_modules
npm install
```

#### **SMS Issues:**
- Check Twilio credentials
- Verify phone number format
- Check SMS character limit
- Monitor Twilio account balance

---

## 📞 **Support & Contact**

### **Technical Support:**
- **Backend Issues**: Check server logs
- **Database Issues**: Use SQLite commands
- **Mobile Issues**: Check Expo logs
- **SMS Issues**: Check Twilio dashboard

### **Documentation:**
- **API Docs**: All endpoints documented above
- **Database Schema**: Complete schema provided
- **SMS Integration**: Twilio setup guide
- **Mobile Setup**: Expo configuration

---

**🚨 Your Women Safety App is ready for the hackathon! All features are implemented and tested.**