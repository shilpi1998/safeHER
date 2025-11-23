import React, { useState, useEffect } from 'react';
import axios from 'axios';
import './AdminDashboard.css';

const API_BASE_URL = 'https://n19cwce-anonymous-8081.exp.direct';

function AdminDashboard() {
  const [stats, setStats] = useState(null);
  const [alerts, setAlerts] = useState([]);
  const [crimeReports, setCrimeReports] = useState([]);
  const [activeTab, setActiveTab] = useState('overview');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    loadDashboardData();
    const interval = setInterval(loadDashboardData, 30000); // Refresh every 30 seconds
    return () => clearInterval(interval);
  }, []);

  const loadDashboardData = async () => {
    setLoading(true);
    try {
      const [statsRes, alertsRes, reportsRes] = await Promise.all([
        axios.get(`${API_BASE_URL}/admin/stats`),
        axios.get(`${API_BASE_URL}/admin/alerts`),
        axios.get(`${API_BASE_URL}/admin/crime-reports`)
      ]);

      setStats(statsRes.data);
      setAlerts(alertsRes.data.alerts);
      setCrimeReports(reportsRes.data.reports);
    } catch (error) {
      console.error('Error loading dashboard data:', error);
    } finally {
      setLoading(false);
    }
  };

  const updateAlertStatus = async (alertId, status) => {
    try {
      // In a real app, you'd have an API endpoint for this
      setAlerts(prev => prev.map(alert => 
        alert.id === alertId ? { ...alert, status } : alert
      ));
      alert(`Alert ${alertId} status updated to ${status}`);
    } catch (error) {
      console.error('Error updating alert:', error);
    }
  };

  const OverviewTab = () => (
    <div className="overview">
      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-icon">👥</div>
          <div className="stat-content">
            <h3>{stats?.totalUsers || 0}</h3>
            <p>Total Users</p>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon">🚨</div>
          <div className="stat-content">
            <h3>{stats?.activeAlerts || 0}</h3>
            <p>Active Alerts</p>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon">📝</div>
          <div className="stat-content">
            <h3>{stats?.totalCrimeReports || 0}</h3>
            <p>Crime Reports</p>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon">🚧</div>
          <div className="stat-content">
            <h3>{stats?.totalGeofences || 0}</h3>
            <p>Geofences</p>
          </div>
        </div>
      </div>

      <div className="recent-activity">
        <h2>Recent Activity</h2>
        <div className="activity-list">
          {alerts.slice(0, 5).map(alert => (
            <div key={alert.id} className="activity-item">
              <div className="activity-icon">🚨</div>
              <div className="activity-content">
                <h4>{alert.type.toUpperCase()} Alert</h4>
                <p>{alert.message}</p>
                <span className="activity-time">
                  {new Date(alert.timestamp).toLocaleString()}
                </span>
              </div>
              <div className={`activity-status ${alert.status}`}>
                {alert.status}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );

  const AlertsTab = () => (
    <div className="alerts">
      <div className="section-header">
        <h2>Emergency Alerts</h2>
        <button className="btn btn-primary" onClick={loadDashboardData}>
          Refresh
        </button>
      </div>

      <div className="alerts-list">
        {alerts.map(alert => (
          <div key={alert.id} className="alert-card">
            <div className="alert-header">
              <h3>🚨 {alert.type.toUpperCase()}</h3>
              <div className={`alert-status ${alert.status}`}>
                {alert.status}
              </div>
            </div>
            
            <div className="alert-content">
              <p><strong>Message:</strong> {alert.message}</p>
              <p><strong>Location:</strong> {alert.location.latitude.toFixed(6)}, {alert.location.longitude.toFixed(6)}</p>
              <p><strong>Time:</strong> {new Date(alert.timestamp).toLocaleString()}</p>
            </div>

            <div className="alert-actions">
              {alert.status === 'active' && (
                <>
                  <button 
                    className="btn btn-warning"
                    onClick={() => updateAlertStatus(alert.id, 'acknowledged')}
                  >
                    Acknowledge
                  </button>
                  <button 
                    className="btn btn-success"
                    onClick={() => updateAlertStatus(alert.id, 'resolved')}
                  >
                    Resolve
                  </button>
                </>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );

  const CrimeReportsTab = () => (
    <div className="crime-reports">
      <div className="section-header">
        <h2>Crime Reports</h2>
        <button className="btn btn-primary" onClick={loadDashboardData}>
          Refresh
        </button>
      </div>

      <div className="reports-list">
        {crimeReports.map(report => (
          <div key={report.id} className="report-card">
            <div className="report-header">
              <h3>📝 {report.crimeType}</h3>
              <div className={`report-severity ${report.severity}`}>
                {report.severity}
              </div>
            </div>
            
            <div className="report-content">
              <p><strong>Description:</strong> {report.description}</p>
              <p><strong>Location:</strong> {report.location.latitude.toFixed(6)}, {report.location.longitude.toFixed(6)}</p>
              <p><strong>Anonymous:</strong> {report.isAnonymous ? 'Yes' : 'No'}</p>
              <p><strong>Status:</strong> {report.status}</p>
              <p><strong>Time:</strong> {new Date(report.timestamp).toLocaleString()}</p>
            </div>

            <div className="report-actions">
              <select 
                className="status-select"
                value={report.status}
                onChange={(e) => {
                  // In a real app, you'd update via API
                  setCrimeReports(prev => prev.map(r => 
                    r.id === report.id ? { ...r, status: e.target.value } : r
                  ));
                }}
              >
                <option value="reported">Reported</option>
                <option value="verified">Verified</option>
                <option value="investigating">Investigating</option>
                <option value="resolved">Resolved</option>
                <option value="false">False Report</option>
              </select>
            </div>
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <div className="admin-dashboard">
      <header className="dashboard-header">
        <h1>🛡️ Women Safety Admin Dashboard</h1>
        <div className="header-actions">
          <button className="btn btn-secondary" onClick={loadDashboardData}>
            {loading ? 'Refreshing...' : 'Refresh'}
          </button>
        </div>
      </header>

      <nav className="dashboard-nav">
        <button 
          className={`nav-btn ${activeTab === 'overview' ? 'active' : ''}`}
          onClick={() => setActiveTab('overview')}
        >
          📊 Overview
        </button>
        <button 
          className={`nav-btn ${activeTab === 'alerts' ? 'active' : ''}`}
          onClick={() => setActiveTab('alerts')}
        >
          🚨 Alerts
        </button>
        <button 
          className={`nav-btn ${activeTab === 'reports' ? 'active' : ''}`}
          onClick={() => setActiveTab('reports')}
        >
          📝 Crime Reports
        </button>
      </nav>

      <main className="dashboard-content">
        {activeTab === 'overview' && <OverviewTab />}
        {activeTab === 'alerts' && <AlertsTab />}
        {activeTab === 'reports' && <CrimeReportsTab />}
      </main>
    </div>
  );
}

export default AdminDashboard;
