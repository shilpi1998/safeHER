# 🏗️ Women Safety App - System Architecture

## System Architecture Flowchart

```mermaid
graph TB
    %% User Interfaces
    subgraph "User Interfaces"
        MA[Mobile App<br/>React Native<br/>iOS/Android]
        WA[Web Client<br/>React<br/>Port 3000]
        AD[Admin Dashboard<br/>React<br/>Port 3001]
    end

    %% Backend Services
    subgraph "Backend Services"
        API[REST API Server<br/>Node.js + Express<br/>Port 5000]
        WS[WebSocket Server<br/>Socket.io<br/>Real-time Communication]
        DB[SQLite Database<br/>women_safety.db<br/>Persistent Storage]
    end

    %% External Services
    subgraph "External Services"
        TWILIO[Twilio SMS Service<br/>Emergency Notifications]
        GPS[GPS/Location Services<br/>Device Location]
        MAPS[Maps API<br/>Location Visualization]
    end

    %% Database Schema
    subgraph "Database Tables"
        USERS[Users Table<br/>User Accounts & Profiles]
        CONTACTS[Emergency Contacts<br/>Contact Information]
        LOCATIONS[Locations Table<br/>GPS Tracking Data]
        ALERTS[Emergency Alerts<br/>SOS & Emergency Events]
        CRIMES[Crime Reports<br/>Incident Reports]
        GEOFENCES[Geofences<br/>Safe Zone Boundaries]
        DANGER[Danger Zones<br/>High-Risk Areas]
    end

    %% Core Features
    subgraph "Core Features"
        SOS[SOS Emergency Alert<br/>One-tap Emergency]
        TRACK[Location Tracking<br/>Real-time GPS]
        GEOFENCE[Geofencing<br/>Virtual Boundaries]
        REPORT[Crime Reporting<br/>Incident Documentation]
        NOTIFY[SMS Notifications<br/>Emergency Contacts]
    end

    %% User Flows
    MA -->|Mobile Login| API
    WA -->|Web Login| API
    AD -->|Admin Access| API
    
    %% API Connections
    API -->|CRUD Operations| DB
    API -->|Real-time Updates| WS
    WS -->|Live Data| MA
    WS -->|Live Data| WA
    WS -->|Live Data| AD

    %% Database Relations
    DB --> USERS
    DB --> CONTACTS
    DB --> LOCATIONS
    DB --> ALERTS
    DB --> CRIMES
    DB --> GEOFENCES
    DB --> DANGER

    %% External Service Integration
    API -->|Send SMS| TWILIO
    MA -->|Get Location| GPS
    WA -->|Get Location| GPS
    MA -->|Map Display| MAPS
    WA -->|Map Display| MAPS

    %% Feature Implementations
    MA -->|Trigger| SOS
    WA -->|Trigger| SOS
    SOS -->|Send Alert| API
    API -->|Notify Contacts| TWILIO
    
    MA -->|Start/Stop| TRACK
    WA -->|Start/Stop| TRACK
    TRACK -->|Update Location| API
    API -->|Store Location| LOCATIONS
    
    MA -->|Create Zone| GEOFENCE
    WA -->|Create Zone| GEOFENCE
    GEOFENCE -->|Save Boundary| API
    API -->|Store Geofence| GEOFENCES
    
    MA -->|Submit Report| REPORT
    WA -->|Submit Report| REPORT
    REPORT -->|Save Report| API
    API -->|Store Report| CRIMES

    %% Admin Functions
    AD -->|View Stats| API
    AD -->|Manage Alerts| API
    AD -->|Review Reports| API
    API -->|Return Data| AD

    %% Styling
    classDef userInterface fill:#e1f5fe,stroke:#01579b,stroke-width:2px
    classDef backend fill:#f3e5f5,stroke:#4a148c,stroke-width:2px
    classDef external fill:#fff3e0,stroke:#e65100,stroke-width:2px
    classDef database fill:#e8f5e8,stroke:#1b5e20,stroke-width:2px
    classDef features fill:#fce4ec,stroke:#880e4f,stroke-width:2px

    class MA,WA,AD userInterface
    class API,WS,DB backend
    class TWILIO,GPS,MAPS external
    class USERS,CONTACTS,LOCATIONS,ALERTS,CRIMES,GEOFENCES,DANGER database
    class SOS,TRACK,GEOFENCE,REPORT,NOTIFY features
```

## Architecture Components

### 🎯 **Frontend Applications**
- **Mobile App (React Native)**: Cross-platform mobile application for iOS/Android
- **Web Client (React)**: Browser-based web application
- **Admin Dashboard (React)**: Administrative interface for monitoring and management

### ⚙️ **Backend Services**
- **REST API Server**: Node.js + Express server handling all API endpoints
- **WebSocket Server**: Socket.io for real-time communication
- **SQLite Database**: Lightweight, file-based database for data persistence

### 📱 **Core Features**
1. **SOS Emergency Alert**: One-tap emergency notification system
2. **Location Tracking**: Real-time GPS monitoring and sharing
3. **Geofencing**: Virtual boundary creation and monitoring
4. **Crime Reporting**: Anonymous incident reporting system
5. **SMS Notifications**: Emergency contact alert system

### 🔗 **External Integrations**
- **Twilio SMS**: Emergency notification service
- **GPS Services**: Device location services
- **Maps API**: Location visualization and mapping

### 🗄️ **Database Schema**
- **Users**: User accounts and profile information
- **Emergency Contacts**: Contact management for emergency notifications
- **Locations**: GPS tracking and location history
- **Emergency Alerts**: SOS alerts and emergency events
- **Crime Reports**: Incident reports and documentation
- **Geofences**: Virtual safety boundaries
- **Danger Zones**: High-risk area definitions

## Data Flow

### 📊 **Emergency Alert Flow**
1. User triggers SOS in mobile/web app
2. App captures current GPS location
3. API receives SOS request with location data
4. Database stores emergency alert
5. API retrieves user's emergency contacts
6. Twilio sends SMS notifications to contacts
7. WebSocket broadcasts alert to admin dashboard
8. Admin can acknowledge/resolve the alert

### 📍 **Location Tracking Flow**
1. User enables location tracking
2. App requests GPS permission and location
3. Location data sent to API every 30 seconds
4. API stores location in database
5. API checks for nearby danger zones
6. API checks geofence boundaries
7. Real-time updates sent via WebSocket
8. Admin dashboard shows live location data

### 🚧 **Geofencing Flow**
1. User creates geofence with center point and radius
2. API stores geofence in database
3. Location updates check geofence boundaries
4. Entry/exit alerts triggered automatically
5. Notifications sent to user and emergency contacts

### 📝 **Crime Reporting Flow**
1. User reports crime incident with details
2. API stores report with location and metadata
3. Report appears in admin dashboard
4. Admin can verify and update report status
5. Reports contribute to crime heatmap data

## Technology Stack

### **Frontend**
- React Native (Mobile)
- React (Web & Admin)
- Expo (Mobile Development)
- Socket.io Client (Real-time)

### **Backend**
- Node.js
- Express.js
- Socket.io
- SQLite3
- Twilio SDK

### **Database**
- SQLite (File-based)
- Relational schema
- ACID compliance
- Cross-platform compatibility

### **External Services**
- Twilio SMS API
- Device GPS/Location Services
- Maps API (for visualization)

## Security Features

- **JWT Authentication**: Secure user sessions
- **Mobile Number Login**: Simple, secure authentication
- **Location Privacy**: User-controlled location sharing
- **Anonymous Reporting**: Optional anonymous crime reporting
- **Emergency Contact Verification**: SMS-based contact validation

## Scalability Considerations

- **Modular Architecture**: Separate frontend and backend services
- **Database Optimization**: Indexed queries for location data
- **Real-time Communication**: Efficient WebSocket connections
- **External Service Integration**: Scalable SMS and mapping services
- **Cross-platform Support**: Mobile and web compatibility

---

*This architecture supports a comprehensive women safety application with real-time location tracking, emergency alerts, geofencing, crime reporting, and administrative oversight capabilities.*
