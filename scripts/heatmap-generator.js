const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const fs = require('fs');

class MumbaiHeatmapGenerator {
  constructor() {
    this.dbPath = path.join(__dirname, '..', 'women_safety.db');
    this.db = null;
    
    // Color scheme for different crime severities
    this.colorScheme = {
      'critical': '#8B0000', // Dark red
      'high': '#DC143C',     // Crimson
      'medium': '#FF8C00',   // Dark orange
      'low': '#FFD700',      // Gold
      'safe': '#90EE90'      // Light green
    };
    
    // Mumbai bounds
    this.mumbaiBounds = {
      north: 19.3200,
      south: 18.9000,
      east: 72.9500,
      west: 72.8000
    };
  }

  // Initialize database connection
  async initDatabase() {
    return new Promise((resolve, reject) => {
      this.db = new sqlite3.Database(this.dbPath, (err) => {
        if (err) {
          console.error('❌ Error opening database:', err.message);
          reject(err);
        } else {
          console.log('✅ Connected to database for heatmap generation');
          resolve();
        }
      });
    });
  }

  // Generate HTML heatmap visualization
  async generateHTMLHeatmap() {
    console.log('🗺️ Generating HTML heatmap visualization...');
    
    // Get heatmap data
    const heatmapData = await this.getHeatmapData();
    const crimeStats = await this.getCrimeStatistics();
    const areaStats = await this.getAreaStatistics();
    
    const html = `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Mumbai Crime Heatmap - SafeHER</title>
    <style>
        * {
            margin: 0;
            padding: 0;
            box-sizing: border-box;
        }
        
        body {
            font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            min-height: 100vh;
            padding: 20px;
        }
        
        .container {
            max-width: 1400px;
            margin: 0 auto;
            background: white;
            border-radius: 15px;
            box-shadow: 0 20px 40px rgba(0,0,0,0.1);
            overflow: hidden;
        }
        
        .header {
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            color: white;
            padding: 30px;
            text-align: center;
        }
        
        .header h1 {
            font-size: 2.5em;
            margin-bottom: 10px;
            font-weight: 300;
        }
        
        .header p {
            font-size: 1.2em;
            opacity: 0.9;
        }
        
        .stats-grid {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
            gap: 20px;
            padding: 30px;
            background: #f8f9fa;
        }
        
        .stat-card {
            background: white;
            padding: 25px;
            border-radius: 10px;
            text-align: center;
            box-shadow: 0 5px 15px rgba(0,0,0,0.08);
            transition: transform 0.3s ease;
        }
        
        .stat-card:hover {
            transform: translateY(-5px);
        }
        
        .stat-number {
            font-size: 2.5em;
            font-weight: bold;
            color: #667eea;
            margin-bottom: 10px;
        }
        
        .stat-label {
            color: #666;
            font-size: 1.1em;
        }
        
        .heatmap-container {
            padding: 30px;
        }
        
        .heatmap-title {
            text-align: center;
            margin-bottom: 30px;
        }
        
        .heatmap-title h2 {
            color: #333;
            font-size: 2em;
            margin-bottom: 10px;
        }
        
        .heatmap-title p {
            color: #666;
            font-size: 1.1em;
        }
        
        .heatmap-grid {
            display: grid;
            grid-template-columns: repeat(40, 1fr);
            gap: 1px;
            background: #e0e0e0;
            border: 2px solid #333;
            border-radius: 10px;
            overflow: hidden;
            margin-bottom: 30px;
        }
        
        .heatmap-cell {
            aspect-ratio: 1;
            transition: all 0.3s ease;
            cursor: pointer;
            position: relative;
        }
        
        .heatmap-cell:hover {
            transform: scale(1.2);
            z-index: 10;
            box-shadow: 0 5px 15px rgba(0,0,0,0.3);
        }
        
        .heatmap-cell.safe { background-color: #90EE90; }
        .heatmap-cell.low { background-color: #FFD700; }
        .heatmap-cell.medium { background-color: #FF8C00; }
        .heatmap-cell.high { background-color: #DC143C; }
        .heatmap-cell.critical { background-color: #8B0000; }
        
        .legend {
            display: flex;
            justify-content: center;
            gap: 30px;
            margin-bottom: 30px;
            flex-wrap: wrap;
        }
        
        .legend-item {
            display: flex;
            align-items: center;
            gap: 10px;
        }
        
        .legend-color {
            width: 20px;
            height: 20px;
            border-radius: 3px;
        }
        
        .legend-text {
            font-weight: 500;
            color: #333;
        }
        
        .area-stats {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
            gap: 20px;
            margin-top: 30px;
        }
        
        .area-card {
            background: white;
            border-radius: 10px;
            padding: 20px;
            box-shadow: 0 5px 15px rgba(0,0,0,0.08);
            border-left: 4px solid #667eea;
        }
        
        .area-name {
            font-size: 1.3em;
            font-weight: bold;
            color: #333;
            margin-bottom: 15px;
        }
        
        .area-metrics {
            display: grid;
            grid-template-columns: repeat(2, 1fr);
            gap: 10px;
        }
        
        .metric {
            display: flex;
            justify-content: space-between;
            padding: 8px 0;
            border-bottom: 1px solid #eee;
        }
        
        .metric:last-child {
            border-bottom: none;
        }
        
        .metric-label {
            color: #666;
        }
        
        .metric-value {
            font-weight: bold;
            color: #333;
        }
        
        .safety-score {
            text-align: center;
            margin-top: 15px;
            padding: 10px;
            border-radius: 5px;
            font-weight: bold;
        }
        
        .safety-score.safe { background: #d4edda; color: #155724; }
        .safety-score.moderate { background: #fff3cd; color: #856404; }
        .safety-score.risky { background: #f8d7da; color: #721c24; }
        
        .crime-breakdown {
            margin-top: 30px;
            padding: 30px;
            background: #f8f9fa;
            border-radius: 10px;
        }
        
        .crime-breakdown h3 {
            text-align: center;
            margin-bottom: 20px;
            color: #333;
        }
        
        .crime-types {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
            gap: 15px;
        }
        
        .crime-type {
            background: white;
            padding: 15px;
            border-radius: 8px;
            text-align: center;
            box-shadow: 0 3px 10px rgba(0,0,0,0.05);
        }
        
        .crime-type-name {
            font-weight: bold;
            margin-bottom: 5px;
            text-transform: capitalize;
        }
        
        .crime-type-count {
            font-size: 1.5em;
            color: #667eea;
            font-weight: bold;
        }
        
        .footer {
            text-align: center;
            padding: 30px;
            background: #f8f9fa;
            color: #666;
        }
        
        @media (max-width: 768px) {
            .heatmap-grid {
                grid-template-columns: repeat(20, 1fr);
            }
            
            .stats-grid {
                grid-template-columns: repeat(2, 1fr);
            }
            
            .legend {
                gap: 15px;
            }
        }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h1>🏙️ Mumbai Crime Heatmap</h1>
            <p>Real-time crime data visualization for the past 7 days</p>
        </div>
        
        <div class="stats-grid">
            <div class="stat-card">
                <div class="stat-number">${crimeStats.totalCrimes}</div>
                <div class="stat-label">Total Crimes</div>
            </div>
            <div class="stat-card">
                <div class="stat-number">${crimeStats.criticalCrimes}</div>
                <div class="stat-label">Critical Crimes</div>
            </div>
            <div class="stat-card">
                <div class="stat-number">${crimeStats.highCrimes}</div>
                <div class="stat-label">High Severity</div>
            </div>
            <div class="stat-card">
                <div class="stat-number">${crimeStats.mediumCrimes}</div>
                <div class="stat-label">Medium Severity</div>
            </div>
            <div class="stat-card">
                <div class="stat-number">${crimeStats.lowCrimes}</div>
                <div class="stat-label">Low Severity</div>
            </div>
            <div class="stat-card">
                <div class="stat-number">${Math.round(crimeStats.avgSafetyScore)}</div>
                <div class="stat-label">Avg Safety Score</div>
            </div>
        </div>
        
        <div class="heatmap-container">
            <div class="heatmap-title">
                <h2>Crime Density Heatmap</h2>
                <p>Each cell represents a 500m x 500m area. Hover over cells for details.</p>
            </div>
            
            <div class="legend">
                <div class="legend-item">
                    <div class="legend-color" style="background-color: #90EE90;"></div>
                    <span class="legend-text">Safe (0-1 crimes)</span>
                </div>
                <div class="legend-item">
                    <div class="legend-color" style="background-color: #FFD700;"></div>
                    <span class="legend-text">Low Risk (2-3 crimes)</span>
                </div>
                <div class="legend-item">
                    <div class="legend-color" style="background-color: #FF8C00;"></div>
                    <span class="legend-text">Medium Risk (4-6 crimes)</span>
                </div>
                <div class="legend-item">
                    <div class="legend-color" style="background-color: #DC143C;"></div>
                    <span class="legend-text">High Risk (7-10 crimes)</span>
                </div>
                <div class="legend-item">
                    <div class="legend-color" style="background-color: #8B0000;"></div>
                    <span class="legend-text">Critical (10+ crimes)</span>
                </div>
            </div>
            
            <div class="heatmap-grid" id="heatmapGrid">
                ${this.generateHeatmapGrid(heatmapData)}
            </div>
        </div>
        
        <div class="area-stats">
            ${this.generateAreaStats(areaStats)}
        </div>
        
        <div class="crime-breakdown">
            <h3>Crime Type Breakdown</h3>
            <div class="crime-types">
                ${this.generateCrimeTypeBreakdown(crimeStats.crimeTypes)}
            </div>
        </div>
        
        <div class="footer">
            <p>Generated on ${new Date().toLocaleString()} | Data source: SafeHER Crime Database</p>
            <p>⚠️ This is simulated data for demonstration purposes</p>
        </div>
    </div>
    
    <script>
        // Add interactivity to heatmap cells
        document.addEventListener('DOMContentLoaded', function() {
            const cells = document.querySelectorAll('.heatmap-cell');
            cells.forEach(cell => {
                cell.addEventListener('mouseenter', function() {
                    const density = this.dataset.density;
                    const area = this.dataset.area;
                    const safetyScore = this.dataset.safetyScore;
                    const dominantCrime = this.dataset.dominantCrime;
                    
                    this.title = 'Area: ' + area + '\\nCrime Density: ' + density + '\\nSafety Score: ' + safetyScore + '\\nDominant Crime: ' + dominantCrime;
                });
            });
        });
    </script>
</body>
</html>`;

    // Save HTML file
    const outputPath = path.join(__dirname, '..', 'public', 'mumbai-heatmap.html');
    fs.writeFileSync(outputPath, html);
    
    console.log(`✅ HTML heatmap generated: ${outputPath}`);
    return outputPath;
  }

  // Get heatmap data from database
  async getHeatmapData() {
    const sql = `
      SELECT * FROM mumbai_heatmap_data 
      ORDER BY crime_density DESC
    `;
    
    return await this.all(sql);
  }

  // Get crime statistics
  async getCrimeStatistics() {
    const sql = `
      SELECT 
        COUNT(*) as total_crimes,
        SUM(CASE WHEN crime_type IN ('murder', 'rape') THEN 1 ELSE 0 END) as critical_crimes,
        SUM(CASE WHEN crime_type IN ('assault', 'robbery') THEN 1 ELSE 0 END) as high_crimes,
        SUM(CASE WHEN crime_type IN ('theft', 'harassment', 'stalking', 'chain_snatching') THEN 1 ELSE 0 END) as medium_crimes,
        SUM(CASE WHEN crime_type IN ('eve_teasing', 'pickpocketing', 'fraud', 'vandalism') THEN 1 ELSE 0 END) as low_crimes
      FROM crime_reports 
      WHERE timestamp >= datetime('now', '-10 days')
      AND latitude BETWEEN ? AND ? AND longitude BETWEEN ? AND ?
    `;
    
    const stats = await this.get(sql, [this.mumbaiBounds.south, this.mumbaiBounds.north, this.mumbaiBounds.west, this.mumbaiBounds.east]);
    
    // Get crime type breakdown
    const crimeTypesSql = `
      SELECT crime_type, COUNT(*) as count
      FROM crime_reports 
      WHERE timestamp >= datetime('now', '-10 days')
      AND latitude BETWEEN ? AND ? AND longitude BETWEEN ? AND ?
      GROUP BY crime_type
      ORDER BY count DESC
    `;
    
    const crimeTypes = await this.all(crimeTypesSql, [this.mumbaiBounds.south, this.mumbaiBounds.north, this.mumbaiBounds.west, this.mumbaiBounds.east]);
    
    // Calculate average safety score from heatmap data
    const safetyScoreSql = `
      SELECT AVG(safety_score) as avg_safety_score
      FROM mumbai_heatmap_data
    `;
    
    const safetyStats = await this.get(safetyScoreSql);
    
    return {
      totalCrimes: stats.total_crimes,
      criticalCrimes: stats.critical_crimes,
      highCrimes: stats.high_crimes,
      mediumCrimes: stats.medium_crimes,
      lowCrimes: stats.low_crimes,
      avgSafetyScore: safetyStats.avg_safety_score || 75,
      crimeTypes: crimeTypes
    };
  }

  // Get area statistics
  async getAreaStatistics() {
    const sql = `
      SELECT 
        area,
        COUNT(*) as total_crimes,
        AVG(safety_score) as avg_safety_score,
        SUM(CASE WHEN dominant_crime_type IN ('murder', 'rape') THEN 1 ELSE 0 END) as critical_crimes,
        SUM(CASE WHEN dominant_crime_type IN ('assault', 'robbery') THEN 1 ELSE 0 END) as high_crimes
      FROM mumbai_heatmap_data 
      GROUP BY area
      ORDER BY total_crimes DESC
      LIMIT 15
    `;
    
    return await this.all(sql);
  }

  // Generate heatmap grid HTML
  generateHeatmapGrid(heatmapData) {
    const gridSize = 40; // 40x40 grid
    const cells = [];
    
    // Create a 2D array to represent the grid
    const grid = Array(gridSize).fill().map(() => Array(gridSize).fill(null));
    
    // Map heatmap data to grid cells
    heatmapData.forEach(point => {
      const latIndex = Math.floor((point.latitude - this.mumbaiBounds.south) / 
        (this.mumbaiBounds.north - this.mumbaiBounds.south) * gridSize);
      const lngIndex = Math.floor((point.longitude - this.mumbaiBounds.west) / 
        (this.mumbaiBounds.east - this.mumbaiBounds.west) * gridSize);
      
      if (latIndex >= 0 && latIndex < gridSize && lngIndex >= 0 && lngIndex < gridSize) {
        grid[latIndex][lngIndex] = point;
      }
    });
    
    // Generate HTML for each cell
    for (let i = 0; i < gridSize; i++) {
      for (let j = 0; j < gridSize; j++) {
        const point = grid[i][j];
        let className = 'heatmap-cell safe';
        let dataAttrs = 'data-density="0" data-area="Mumbai" data-safety-score="100" data-dominant-crime="none"';
        
        if (point) {
          const density = point.crime_density;
          if (density >= 10) className = 'heatmap-cell critical';
          else if (density >= 7) className = 'heatmap-cell high';
          else if (density >= 4) className = 'heatmap-cell medium';
          else if (density >= 2) className = 'heatmap-cell low';
          
          dataAttrs = `data-density="${density}" data-area="${point.area}" data-safety-score="${point.safety_score}" data-dominant-crime="${point.dominant_crime_type}"`;
        }
        
        cells.push(`<div class="${className}" ${dataAttrs}></div>`);
      }
    }
    
    return cells.join('');
  }

  // Generate area statistics HTML
  generateAreaStats(areaStats) {
    return areaStats.map(area => {
      const safetyClass = area.avg_safety_score >= 80 ? 'safe' : 
                         area.avg_safety_score >= 60 ? 'moderate' : 'risky';
      
      return `
        <div class="area-card">
          <div class="area-name">${area.area}</div>
          <div class="area-metrics">
            <div class="metric">
              <span class="metric-label">Total Crimes:</span>
              <span class="metric-value">${area.total_crimes}</span>
            </div>
            <div class="metric">
              <span class="metric-label">Critical:</span>
              <span class="metric-value">${area.critical_crimes}</span>
            </div>
            <div class="metric">
              <span class="metric-label">High Severity:</span>
              <span class="metric-value">${area.high_crimes}</span>
            </div>
            <div class="metric">
              <span class="metric-label">Safety Score:</span>
              <span class="metric-value">${Math.round(area.avg_safety_score)}</span>
            </div>
          </div>
          <div class="safety-score ${safetyClass}">
            ${safetyClass.toUpperCase()} RISK
          </div>
        </div>
      `;
    }).join('');
  }

  // Generate crime type breakdown HTML
  generateCrimeTypeBreakdown(crimeTypes) {
    return crimeTypes.map(crime => `
      <div class="crime-type">
        <div class="crime-type-name">${crime.crime_type.replace('_', ' ')}</div>
        <div class="crime-type-count">${crime.count}</div>
      </div>
    `).join('');
  }

  // Generic database methods
  get(sql, params = []) {
    return new Promise((resolve, reject) => {
      this.db.get(sql, params, (err, row) => {
        if (err) reject(err);
        else resolve(row);
      });
    });
  }

  all(sql, params = []) {
    return new Promise((resolve, reject) => {
      this.db.all(sql, params, (err, rows) => {
        if (err) reject(err);
        else resolve(rows);
      });
    });
  }

  // Main execution method
  async run() {
    try {
      console.log('🗺️ Starting Mumbai Heatmap Generation...');
      
      await this.initDatabase();
      const outputPath = await this.generateHTMLHeatmap();
      
      console.log('✅ Mumbai heatmap generation completed successfully!');
      console.log(`📄 Heatmap saved to: ${outputPath}`);
      console.log('🌐 Open the HTML file in your browser to view the heatmap');
      
    } catch (error) {
      console.error('❌ Error in heatmap generation:', error);
    } finally {
      if (this.db) {
        this.db.close();
      }
    }
  }
}

// Run the generator if this file is executed directly
if (require.main === module) {
  const generator = new MumbaiHeatmapGenerator();
  generator.run();
}

module.exports = MumbaiHeatmapGenerator;
