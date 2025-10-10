const sqlite3 = require('sqlite3').verbose();
const path = require('path');

class Database {
  constructor() {
    this.db = null;
    this.dbPath = path.join(__dirname, 'women_safety.db');
  }

  // Initialize database connection and create tables
  async init() {
    return new Promise((resolve, reject) => {
      this.db = new sqlite3.Database(this.dbPath, (err) => {
        if (err) {
          console.error('❌ Error opening database:', err.message);
          reject(err);
        } else {
          console.log('✅ Connected to SQLite database:', this.dbPath);
          this.createTables()
            .then(() => {
              console.log('✅ Database tables created successfully');
              resolve();
            })
            .catch(reject);
        }
      });
    });
  }

  // Create all necessary tables
  async createTables() {
    const tables = [
      // Users table
      `CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        email TEXT UNIQUE,
        phone TEXT UNIQUE,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )`,

      // Emergency contacts table
      `CREATE TABLE IF NOT EXISTS emergency_contacts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id TEXT NOT NULL,
        name TEXT NOT NULL,
        phone TEXT NOT NULL,
        relationship TEXT NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
      )`,

      // Locations table
      `CREATE TABLE IF NOT EXISTS locations (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id TEXT NOT NULL,
        latitude REAL NOT NULL,
        longitude REAL NOT NULL,
        address TEXT,
        timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
      )`,

      // Emergency alerts table
      `CREATE TABLE IF NOT EXISTS emergency_alerts (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        latitude REAL NOT NULL,
        longitude REAL NOT NULL,
        message TEXT NOT NULL,
        type TEXT DEFAULT 'sos',
        status TEXT DEFAULT 'active',
        timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
      )`,

      // Crime reports table
      `CREATE TABLE IF NOT EXISTS crime_reports (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id TEXT NOT NULL,
        latitude REAL NOT NULL,
        longitude REAL NOT NULL,
        crime_type TEXT NOT NULL,
        description TEXT,
        timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
      )`,

      // Geofences table
      `CREATE TABLE IF NOT EXISTS geofences (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id TEXT NOT NULL,
        name TEXT NOT NULL,
        latitude REAL NOT NULL,
        longitude REAL NOT NULL,
        radius INTEGER NOT NULL,
        type TEXT DEFAULT 'safe',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
      )`,
      
      `CREATE TABLE IF NOT EXISTS geofence_states (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id TEXT NOT NULL,
        geofence_id INTEGER NOT NULL,
        is_inside BOOLEAN DEFAULT FALSE,
        last_updated DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
        FOREIGN KEY (geofence_id) REFERENCES geofences (id) ON DELETE CASCADE,
        UNIQUE(user_id, geofence_id)
      )`,

      // Danger zones table
      `CREATE TABLE IF NOT EXISTS danger_zones (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        type TEXT NOT NULL,
        severity TEXT NOT NULL,
        latitude REAL NOT NULL,
        longitude REAL NOT NULL,
        radius INTEGER NOT NULL,
        description TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )`,

      // Live sessions table
      `CREATE TABLE IF NOT EXISTS live_sessions (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        start_time DATETIME NOT NULL,
        end_time DATETIME NOT NULL,
        is_active BOOLEAN DEFAULT TRUE,
        last_latitude REAL,
        last_longitude REAL,
        last_address TEXT,
        last_updated DATETIME,
        share_url TEXT NOT NULL,
        update_interval INTEGER DEFAULT 30000,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
      )`
    ];

    for (const table of tables) {
      await this.run(table);
    }
  }

  // Generic run method for SQL queries
  run(sql, params = []) {
    return new Promise((resolve, reject) => {
      this.db.run(sql, params, function(err) {
        if (err) {
          console.error('❌ Database error:', err.message);
          reject(err);
        } else {
          resolve({ id: this.lastID, changes: this.changes });
        }
      });
    });
  }

  // Generic get method for single row queries
  get(sql, params = []) {
    return new Promise((resolve, reject) => {
      this.db.get(sql, params, (err, row) => {
        if (err) {
          console.error('❌ Database error:', err.message);
          reject(err);
        } else {
          resolve(row);
        }
      });
    });
  }

  // Generic all method for multiple row queries
  all(sql, params = []) {
    return new Promise((resolve, reject) => {
      this.db.all(sql, params, (err, rows) => {
        if (err) {
          console.error('❌ Database error:', err.message);
          reject(err);
        } else {
          resolve(rows);
        }
      });
    });
  }

  // User operations
  async createUser(user) {
    const sql = `INSERT INTO users (id, name, email, phone) VALUES (?, ?, ?, ?)`;
    await this.run(sql, [user.id, user.name, user.email, user.phone]);
    console.log(`👤 User created in database: ${user.name} (${user.phone})`);
    return user;
  }

  async getUserById(id) {
    const sql = `SELECT * FROM users WHERE id = ?`;
    return await this.get(sql, [id]);
  }

  async getUserByPhone(phone) {
    const sql = `SELECT * FROM users WHERE phone = ?`;
    return await this.get(sql, [phone]);
  }

  async getAllUsers() {
    const sql = `SELECT * FROM users ORDER BY created_at DESC`;
    return await this.all(sql);
  }

  // Emergency contacts operations
  async addEmergencyContact(userId, contact) {
    const sql = `INSERT INTO emergency_contacts (user_id, name, phone, relationship) VALUES (?, ?, ?, ?)`;
    const result = await this.run(sql, [userId, contact.name, contact.phone, contact.relationship]);
    console.log(`📱 Emergency contact added to database: ${contact.name} (${contact.phone})`);
    return { ...contact, id: result.id };
  }

  async getEmergencyContacts(userId) {
    const sql = `SELECT * FROM emergency_contacts WHERE user_id = ? ORDER BY created_at DESC`;
    return await this.all(sql, [userId]);
  }

  async updateEmergencyContacts(userId, contacts) {
    // First, delete existing contacts
    await this.run(`DELETE FROM emergency_contacts WHERE user_id = ?`, [userId]);
    
    // Then insert new contacts
    for (const contact of contacts) {
      await this.addEmergencyContact(userId, contact);
    }
    
    console.log(`📱 Emergency contacts updated in database for user ${userId}: ${contacts.length} contacts`);
    return contacts;
  }

  async deleteEmergencyContact(contactId) {
    const sql = `DELETE FROM emergency_contacts WHERE id = ?`;
    await this.run(sql, [contactId]);
    console.log(`📱 Emergency contact deleted from database: ${contactId}`);
  }

  // Location operations
  async addLocation(userId, location) {
    const sql = `INSERT INTO locations (user_id, latitude, longitude, address) VALUES (?, ?, ?, ?)`;
    await this.run(sql, [userId, location.latitude, location.longitude, location.address]);
    console.log(`📍 Location added to database for user ${userId}: ${location.latitude}, ${location.longitude}`);
  }

  async getLocations(userId) {
    const sql = `SELECT * FROM locations WHERE user_id = ? ORDER BY timestamp DESC LIMIT 100`;
    return await this.all(sql, [userId]);
  }

  // Emergency alert operations
  async addEmergencyAlert(alert) {
    const sql = `INSERT INTO emergency_alerts (id, user_id, latitude, longitude, message, type, status) VALUES (?, ?, ?, ?, ?, ?, ?)`;
    await this.run(sql, [alert.id, alert.userId, alert.location.latitude, alert.location.longitude, alert.message, alert.type, alert.status]);
    console.log(`🚨 Emergency alert added to database: ${alert.id}`);
    return alert;
  }

  async getEmergencyAlerts() {
    const sql = `SELECT ea.*, u.name as user_name FROM emergency_alerts ea JOIN users u ON ea.user_id = u.id ORDER BY ea.timestamp DESC`;
    return await this.all(sql);
  }

  async getActiveEmergencyAlerts() {
    const sql = `SELECT ea.*, u.name as user_name FROM emergency_alerts ea JOIN users u ON ea.user_id = u.id WHERE ea.status = 'active' ORDER BY ea.timestamp DESC`;
    return await this.all(sql);
  }

  // Crime report operations
  async addCrimeReport(report) {
    const sql = `INSERT INTO crime_reports (user_id, latitude, longitude, crime_type, description) VALUES (?, ?, ?, ?, ?)`;
    const result = await this.run(sql, [report.userId, report.latitude, report.longitude, report.crimeType, report.description]);
    console.log(`🚨 Crime report added to database: ${result.id}`);
    return { ...report, id: result.id };
  }

  async getCrimeReports() {
    const sql = `SELECT cr.*, u.name as user_name FROM crime_reports cr JOIN users u ON cr.user_id = u.id ORDER BY cr.timestamp DESC`;
    return await this.all(sql);
  }

  // Geofence operations
  async addGeofence(userId, geofence) {
    const sql = `INSERT INTO geofences (user_id, name, latitude, longitude, radius, type) VALUES (?, ?, ?, ?, ?, ?)`;
    const result = await this.run(sql, [userId, geofence.name, geofence.latitude, geofence.longitude, geofence.radius, geofence.type || 'safe']);
    console.log(`📍 Geofence added to database: ${geofence.name}`);
    return { ...geofence, id: result.id };
  }

  async getGeofences(userId) {
    const sql = `SELECT * FROM geofences WHERE user_id = ? ORDER BY created_at DESC`;
    return await this.all(sql, [userId]);
  }

  async updateGeofenceState(userId, geofenceId, isInside) {
    console.log(`💾 DATABASE: Updating geofence state`);
    console.log(`💾 User ID: ${userId}`);
    console.log(`💾 Geofence ID: ${geofenceId}`);
    console.log(`💾 Is Inside: ${isInside}`);
    console.log(`💾 Timestamp: ${new Date().toISOString()}`);
    
    const sql = `
      INSERT OR REPLACE INTO geofence_states (user_id, geofence_id, is_inside, last_updated)
      VALUES (?, ?, ?, CURRENT_TIMESTAMP)
    `;
    await this.run(sql, [userId, geofenceId, isInside]);
    console.log(`💾 Geofence state updated successfully`);
  }

  async getGeofenceState(userId, geofenceId) {
    console.log(`🔍 DATABASE: Getting geofence state`);
    console.log(`🔍 User ID: ${userId}`);
    console.log(`🔍 Geofence ID: ${geofenceId}`);
    
    const sql = `SELECT * FROM geofence_states WHERE user_id = ? AND geofence_id = ?`;
    const result = await this.get(sql, [userId, geofenceId]);
    
    if (result) {
      console.log(`🔍 Found state: is_inside=${result.is_inside}, last_updated=${result.last_updated}`);
    } else {
      console.log(`🔍 No previous state found (first time checking this geofence)`);
    }
    
    return result;
  }

  async getAllGeofenceStates(userId) {
    const sql = `
      SELECT gs.*, g.name as geofence_name, g.type as geofence_type
      FROM geofence_states gs
      JOIN geofences g ON gs.geofence_id = g.id
      WHERE gs.user_id = ?
    `;
    return await this.all(sql, [userId]);
  }

  // Danger zone operations
  async addDangerZone(dangerZone) {
    const sql = `INSERT INTO danger_zones (id, name, type, severity, latitude, longitude, radius, description) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`;
    await this.run(sql, [dangerZone.id, dangerZone.name, dangerZone.type, dangerZone.severity, dangerZone.location.latitude, dangerZone.location.longitude, dangerZone.radius, dangerZone.description]);
    console.log(`⚠️ Danger zone added to database: ${dangerZone.name}`);
    return dangerZone;
  }

  async getDangerZones() {
    const sql = `SELECT * FROM danger_zones ORDER BY created_at DESC`;
    return await this.all(sql);
  }

  // Live sessions operations
  async createLiveSession(session) {
    const sql = `INSERT INTO live_sessions (
      id, user_id, start_time, end_time, is_active, share_url, update_interval
    ) VALUES (?, ?, ?, ?, ?, ?, ?)`;
    
    await this.run(sql, [
      session.id,
      session.userId,
      session.startTime.toISOString(),
      session.endTime.toISOString(),
      session.isActive,
      session.shareUrl,
      session.updateInterval || 30000
    ]);
    
    console.log(`💾 Live session ${session.id} saved to database`);
    return session;
  }

  async updateLiveSession(sessionId, updates) {
    const fields = [];
    const values = [];
    
    if (updates.lastLocation) {
      fields.push('last_latitude = ?', 'last_longitude = ?', 'last_address = ?', 'last_updated = ?');
      values.push(
        updates.lastLocation.latitude,
        updates.lastLocation.longitude,
        updates.lastLocation.address,
        updates.lastLocation.timestamp.toISOString()
      );
    }
    
    if (updates.isActive !== undefined) {
      fields.push('is_active = ?');
      values.push(updates.isActive);
    }
    
    if (fields.length === 0) return;
    
    const sql = `UPDATE live_sessions SET ${fields.join(', ')} WHERE id = ?`;
    values.push(sessionId);
    
    await this.run(sql, values);
    console.log(`💾 Live session ${sessionId} updated in database`);
  }

  async getLiveSession(sessionId) {
    const sql = `SELECT * FROM live_sessions WHERE id = ?`;
    const row = await this.get(sql, [sessionId]);
    
    if (!row) return null;
    
    return {
      id: row.id,
      userId: row.user_id,
      startTime: new Date(row.start_time),
      endTime: new Date(row.end_time),
      isActive: Boolean(row.is_active),
      lastLocation: row.last_latitude ? {
        latitude: row.last_latitude,
        longitude: row.last_longitude,
        address: row.last_address,
        timestamp: new Date(row.last_updated)
      } : null,
      shareUrl: row.share_url,
      updateInterval: row.update_interval || 30000,
      createdAt: new Date(row.created_at)
    };
  }

  async getActiveLiveSessions(userId = null) {
    let sql = `SELECT * FROM live_sessions WHERE is_active = 1`;
    const params = [];
    
    if (userId) {
      sql += ` AND user_id = ?`;
      params.push(userId);
    }
    
    sql += ` ORDER BY created_at DESC`;
    
    const rows = await this.all(sql, params);
    
    return rows.map(row => ({
      id: row.id,
      userId: row.user_id,
      startTime: new Date(row.start_time),
      endTime: new Date(row.end_time),
      isActive: Boolean(row.is_active),
      lastLocation: row.last_latitude ? {
        latitude: row.last_latitude,
        longitude: row.last_longitude,
        address: row.last_address,
        timestamp: new Date(row.last_updated)
      } : null,
      shareUrl: row.share_url,
      updateInterval: row.update_interval || 30000,
      createdAt: new Date(row.created_at)
    }));
  }

  async stopLiveSession(sessionId) {
    const sql = `UPDATE live_sessions SET is_active = 0 WHERE id = ?`;
    await this.run(sql, [sessionId]);
    console.log(`💾 Live session ${sessionId} stopped in database`);
  }

  async cleanupExpiredSessions() {
    const sql = `UPDATE live_sessions SET is_active = 0 WHERE end_time < datetime('now') AND is_active = 1`;
    const result = await this.run(sql);
    console.log(`🧹 Cleaned up ${result.changes} expired live sessions`);
  }

  async clearAllLiveSessions() {
    const sql = `UPDATE live_sessions SET is_active = 0 WHERE is_active = 1`;
    const result = await this.run(sql);
    console.log(`🧹 Cleared ${result.changes} active live sessions from database`);
    return result.changes;
  }

  // Statistics operations
  async getStats() {
    const stats = await Promise.all([
      this.get(`SELECT COUNT(*) as count FROM users`),
      this.get(`SELECT COUNT(*) as count FROM emergency_alerts WHERE status = 'active'`),
      this.get(`SELECT COUNT(*) as count FROM crime_reports`),
      this.get(`SELECT COUNT(*) as count FROM geofences`),
      this.get(`SELECT COUNT(*) as count FROM danger_zones`),
      this.get(`SELECT COUNT(*) as count FROM live_sessions WHERE is_active = 1`)
    ]);

    return {
      totalUsers: stats[0].count,
      activeAlerts: stats[1].count,
      totalCrimeReports: stats[2].count,
      totalGeofences: stats[3].count,
      dangerZones: stats[4].count,
      activeLiveSessions: stats[5].count
    };
  }

  // Close database connection
  close() {
    if (this.db) {
      this.db.close((err) => {
        if (err) {
          console.error('❌ Error closing database:', err.message);
        } else {
          console.log('✅ Database connection closed');
        }
      });
    }
  }
}

module.exports = Database;
