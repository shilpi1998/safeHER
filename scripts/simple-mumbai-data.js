const sqlite3 = require('sqlite3').verbose();
const path = require('path');

// Simple script to add Mumbai crime data for past 10 days
async function addMumbaiCrimeData() {
  const dbPath = path.join(__dirname, '..', 'women_safety.db');
  
  return new Promise((resolve, reject) => {
    const db = new sqlite3.Database(dbPath, (err) => {
      if (err) {
        console.error('❌ Error opening database:', err.message);
        reject(err);
        return;
      }
      
      console.log('✅ Connected to database');
      
      // Comprehensive Mumbai areas with coordinates and crime risk levels
      // Reorganized for more colorful distribution: Safe, Low, Medium, High, Critical
      const mumbaiAreas = [
        // SAFE AREAS (0-1 crimes) - Green markers - Mumbai's Safest Locations
        { name: 'Marine Drive', lat: 18.9400, lng: 72.8200, risk: 'safe', multiplier: 0.2 },
        { name: 'Nariman Point', lat: 18.9200, lng: 72.8200, risk: 'safe', multiplier: 0.3 },
        { name: 'Colaba', lat: 18.9100, lng: 72.8100, risk: 'safe', multiplier: 0.3 },
        { name: 'IIT Bombay', lat: 19.1300, lng: 72.9200, risk: 'safe', multiplier: 0.1 },
        { name: 'Hiranandani', lat: 19.1100, lng: 72.9100, risk: 'safe', multiplier: 0.2 },
        { name: 'Powai Lake', lat: 19.1200, lng: 72.9000, risk: 'safe', multiplier: 0.2 },
        { name: 'Film City', lat: 19.2000, lng: 72.8800, risk: 'safe', multiplier: 0.2 },
        { name: 'Aarey Colony', lat: 19.1800, lng: 72.8700, risk: 'safe', multiplier: 0.2 },
        { name: 'Seven Bungalows', lat: 19.1700, lng: 72.8000, risk: 'safe', multiplier: 0.2 },
        { name: 'Four Bungalows', lat: 19.1600, lng: 72.8100, risk: 'safe', multiplier: 0.2 },
        { name: 'Carter Road', lat: 19.0400, lng: 72.8300, risk: 'safe', multiplier: 0.2 },
        { name: 'Khar Danda', lat: 19.0300, lng: 72.8200, risk: 'safe', multiplier: 0.2 },
        { name: 'Charni Road', lat: 18.9500, lng: 72.8200, risk: 'safe', multiplier: 0.2 },
        { name: 'Marine Lines', lat: 18.9400, lng: 72.8200, risk: 'safe', multiplier: 0.2 },
        { name: 'Prabhadevi', lat: 19.0200, lng: 72.8400, risk: 'safe', multiplier: 0.2 },
        { name: 'Seawoods', lat: 19.0200, lng: 73.0200, risk: 'safe', multiplier: 0.2 },
        { name: 'Kharghar', lat: 19.0400, lng: 73.0600, risk: 'safe', multiplier: 0.2 },
        { name: 'Belapur', lat: 19.0200, lng: 73.0400, risk: 'safe', multiplier: 0.2 },
        { name: 'Nerul', lat: 19.0300, lng: 73.0200, risk: 'safe', multiplier: 0.2 },
        { name: 'Dronagiri', lat: 18.8500, lng: 72.9800, risk: 'safe', multiplier: 0.2 },
        { name: 'Karanjade', lat: 18.8200, lng: 73.0100, risk: 'safe', multiplier: 0.2 },
        { name: 'Boisar', lat: 19.8000, lng: 72.7500, risk: 'safe', multiplier: 0.2 },
        { name: 'Palghar', lat: 19.7000, lng: 72.7700, risk: 'safe', multiplier: 0.2 },
        { name: 'Dahanu', lat: 19.9700, lng: 72.7300, risk: 'safe', multiplier: 0.2 },
        { name: 'Karjat', lat: 19.0400, lng: 73.3200, risk: 'safe', multiplier: 0.2 },
        { name: 'Badlapur', lat: 19.1500, lng: 73.2600, risk: 'safe', multiplier: 0.2 },
        { name: 'Ambernath', lat: 19.2100, lng: 73.1800, risk: 'safe', multiplier: 0.2 },
        
        // Additional Safe Areas in Mumbai - Premium Locations
        { name: 'Gateway of India', lat: 18.9220, lng: 72.8347, risk: 'safe', multiplier: 0.1 },
        { name: 'Taj Hotel', lat: 18.9217, lng: 72.8331, risk: 'safe', multiplier: 0.1 },
        { name: 'Oberoi Hotel', lat: 18.9250, lng: 72.8300, risk: 'safe', multiplier: 0.1 },
        { name: 'Trident Hotel', lat: 18.9250, lng: 72.8300, risk: 'safe', multiplier: 0.1 },
        { name: 'JW Marriott', lat: 18.9300, lng: 72.8250, risk: 'safe', multiplier: 0.1 },
        { name: 'ITC Maratha', lat: 19.1000, lng: 72.8600, risk: 'safe', multiplier: 0.1 },
        { name: 'Leela Hotel', lat: 19.1200, lng: 72.8500, risk: 'safe', multiplier: 0.1 },
        { name: 'St. Regis Hotel', lat: 19.1100, lng: 72.8400, risk: 'safe', multiplier: 0.1 },
        { name: 'Four Seasons Hotel', lat: 19.1000, lng: 72.8300, risk: 'safe', multiplier: 0.1 },
        { name: 'Sofitel Hotel', lat: 19.0900, lng: 72.8200, risk: 'safe', multiplier: 0.1 },
        
        // Safe Educational Institutions
        { name: 'Mumbai University', lat: 19.0200, lng: 72.8500, risk: 'safe', multiplier: 0.1 },
        { name: 'SNDT University', lat: 19.0300, lng: 72.8400, risk: 'safe', multiplier: 0.1 },
        { name: 'NMIMS University', lat: 19.0400, lng: 72.8300, risk: 'safe', multiplier: 0.1 },
        { name: 'SP Jain Institute', lat: 19.0500, lng: 72.8200, risk: 'safe', multiplier: 0.1 },
        { name: 'TISS Mumbai', lat: 19.0600, lng: 72.8100, risk: 'safe', multiplier: 0.1 },
        { name: 'Xavier Institute', lat: 19.0700, lng: 72.8000, risk: 'safe', multiplier: 0.1 },
        { name: 'Bombay Scottish School', lat: 19.0800, lng: 72.7900, risk: 'safe', multiplier: 0.1 },
        { name: 'Cathedral School', lat: 19.0900, lng: 72.7800, risk: 'safe', multiplier: 0.1 },
        { name: 'Dhirubhai Ambani School', lat: 19.1000, lng: 72.7700, risk: 'safe', multiplier: 0.1 },
        { name: 'Podar School', lat: 19.1100, lng: 72.7600, risk: 'safe', multiplier: 0.1 },
        
        // Safe Parks and Gardens
        { name: 'Hanging Gardens', lat: 18.9500, lng: 72.8000, risk: 'safe', multiplier: 0.1 },
        { name: 'Kamala Nehru Park', lat: 18.9600, lng: 72.8100, risk: 'safe', multiplier: 0.1 },
        { name: 'Sanjay Gandhi National Park', lat: 19.2000, lng: 72.9000, risk: 'safe', multiplier: 0.1 },
        { name: 'Bandra Fort', lat: 19.0400, lng: 72.8200, risk: 'safe', multiplier: 0.1 },
        { name: 'Worli Sea Face', lat: 19.0100, lng: 72.8200, risk: 'safe', multiplier: 0.1 },
        { name: 'Juhu Beach', lat: 19.1000, lng: 72.8200, risk: 'safe', multiplier: 0.1 },
        { name: 'Versova Beach', lat: 19.1200, lng: 72.8000, risk: 'safe', multiplier: 0.1 },
        { name: 'Aksa Beach', lat: 19.1500, lng: 72.7800, risk: 'safe', multiplier: 0.1 },
        { name: 'Madh Island', lat: 19.1800, lng: 72.7500, risk: 'safe', multiplier: 0.1 },
        { name: 'Gorai Beach', lat: 19.2000, lng: 72.7300, risk: 'safe', multiplier: 0.1 },
        
        // Safe Shopping Areas
        { name: 'Phoenix Mills', lat: 19.0200, lng: 72.8300, risk: 'safe', multiplier: 0.1 },
        { name: 'High Street Phoenix', lat: 19.0300, lng: 72.8400, risk: 'safe', multiplier: 0.1 },
        { name: 'Inorbit Mall', lat: 19.0400, lng: 72.8500, risk: 'safe', multiplier: 0.1 },
        { name: 'R City Mall', lat: 19.0500, lng: 72.8600, risk: 'safe', multiplier: 0.1 },
        { name: 'Infiniti Mall', lat: 19.0600, lng: 72.8700, risk: 'safe', multiplier: 0.1 },
        { name: 'Oberoi Mall', lat: 19.0700, lng: 72.8800, risk: 'safe', multiplier: 0.1 },
        { name: 'Growels Mall', lat: 19.0800, lng: 72.8900, risk: 'safe', multiplier: 0.1 },
        { name: 'Nirmal Lifestyle', lat: 19.0900, lng: 72.9000, risk: 'safe', multiplier: 0.1 },
        { name: 'Crossroads Mall', lat: 19.1000, lng: 72.9100, risk: 'safe', multiplier: 0.1 },
        { name: 'Atria Mall', lat: 19.1100, lng: 72.9200, risk: 'safe', multiplier: 0.1 },
        
        // Safe Corporate Areas
        { name: 'BKC (Bandra Kurla Complex)', lat: 19.0600, lng: 72.8700, risk: 'safe', multiplier: 0.1 },
        { name: 'Cyber City', lat: 19.0700, lng: 72.8800, risk: 'safe', multiplier: 0.1 },
        { name: 'Mindspace', lat: 19.0800, lng: 72.8900, risk: 'safe', multiplier: 0.1 },
        { name: 'Goregaon East IT Park', lat: 19.1500, lng: 72.8600, risk: 'safe', multiplier: 0.1 },
        { name: 'Malad IT Park', lat: 19.1800, lng: 72.8500, risk: 'safe', multiplier: 0.1 },
        { name: 'Andheri IT Park', lat: 19.1200, lng: 72.8700, risk: 'safe', multiplier: 0.1 },
        { name: 'Powai IT Park', lat: 19.1100, lng: 72.9000, risk: 'safe', multiplier: 0.1 },
        { name: 'Vikhroli IT Park', lat: 19.1000, lng: 72.9400, risk: 'safe', multiplier: 0.1 },
        { name: 'Thane IT Park', lat: 19.2200, lng: 72.9800, risk: 'safe', multiplier: 0.1 },
        { name: 'Navi Mumbai IT Park', lat: 19.0300, lng: 73.0200, risk: 'safe', multiplier: 0.1 },
        
        // Safe Residential Areas
        { name: 'Pali Hill', lat: 19.0500, lng: 72.8300, risk: 'safe', multiplier: 0.1 },
        { name: 'Altamount Road', lat: 18.9600, lng: 72.8100, risk: 'safe', multiplier: 0.1 },
        { name: 'Pedder Road', lat: 18.9700, lng: 72.8200, risk: 'safe', multiplier: 0.1 },
        { name: 'Malabar Hill', lat: 18.9500, lng: 72.8000, risk: 'safe', multiplier: 0.1 },
        { name: 'Cuffe Parade', lat: 18.9200, lng: 72.8200, risk: 'safe', multiplier: 0.1 },
        { name: 'Breach Candy', lat: 18.9400, lng: 72.8100, risk: 'safe', multiplier: 0.1 },
        { name: 'Tardeo', lat: 18.9600, lng: 72.8200, risk: 'safe', multiplier: 0.1 },
        { name: 'Gamdevi', lat: 18.9700, lng: 72.8300, risk: 'safe', multiplier: 0.1 },
        { name: 'Grant Road', lat: 18.9600, lng: 72.8200, risk: 'safe', multiplier: 0.1 },
        { name: 'Kemps Corner', lat: 18.9500, lng: 72.8100, risk: 'safe', multiplier: 0.1 },
        
        // Safe Healthcare Areas
        { name: 'Lilavati Hospital', lat: 19.0400, lng: 72.8200, risk: 'safe', multiplier: 0.1 },
        { name: 'Kokilaben Hospital', lat: 19.0500, lng: 72.8300, risk: 'safe', multiplier: 0.1 },
        { name: 'Nanavati Hospital', lat: 19.0600, lng: 72.8400, risk: 'safe', multiplier: 0.1 },
        { name: 'Breach Candy Hospital', lat: 18.9400, lng: 72.8100, risk: 'safe', multiplier: 0.1 },
        { name: 'Jaslok Hospital', lat: 18.9600, lng: 72.8200, risk: 'safe', multiplier: 0.1 },
        { name: 'Bombay Hospital', lat: 18.9500, lng: 72.8300, risk: 'safe', multiplier: 0.1 },
        { name: 'Saifee Hospital', lat: 18.9700, lng: 72.8400, risk: 'safe', multiplier: 0.1 },
        { name: 'Wockhardt Hospital', lat: 19.0700, lng: 72.8500, risk: 'safe', multiplier: 0.1 },
        { name: 'Fortis Hospital', lat: 19.0800, lng: 72.8600, risk: 'safe', multiplier: 0.1 },
        { name: 'Apollo Hospital', lat: 19.0900, lng: 72.8700, risk: 'safe', multiplier: 0.1 },
        
        // Safe Religious Places
        { name: 'Siddhivinayak Temple', lat: 19.0200, lng: 72.8500, risk: 'safe', multiplier: 0.1 },
        { name: 'Mahalaxmi Temple', lat: 18.9800, lng: 72.8200, risk: 'safe', multiplier: 0.1 },
        { name: 'Haji Ali Dargah', lat: 18.9800, lng: 72.8100, risk: 'safe', multiplier: 0.1 },
        { name: 'Mount Mary Church', lat: 19.0400, lng: 72.8200, risk: 'safe', multiplier: 0.1 },
        { name: 'St. Thomas Cathedral', lat: 18.9300, lng: 72.8300, risk: 'safe', multiplier: 0.1 },
        { name: 'ISKCON Temple', lat: 19.1000, lng: 72.9000, risk: 'safe', multiplier: 0.1 },
        { name: 'Babulnath Temple', lat: 18.9600, lng: 72.8100, risk: 'safe', multiplier: 0.1 },
        { name: 'Mumbadevi Temple', lat: 18.9400, lng: 72.8300, risk: 'safe', multiplier: 0.1 },
        { name: 'Walkeshwar Temple', lat: 18.9500, lng: 72.8000, risk: 'safe', multiplier: 0.1 },
        { name: 'Banganga Tank', lat: 18.9600, lng: 72.8000, risk: 'safe', multiplier: 0.1 },
        
        // LOW RISK AREAS (2-3 crimes) - Yellow markers
        { name: 'Bandra', lat: 19.0544, lng: 72.8406, risk: 'low', multiplier: 1.2 },
        { name: 'Juhu', lat: 19.1078, lng: 72.8263, risk: 'low', multiplier: 1.1 },
        { name: 'Fort', lat: 18.9300, lng: 72.8300, risk: 'low', multiplier: 1.3 },
        { name: 'Mumbai Central', lat: 18.9750, lng: 72.8258, risk: 'low', multiplier: 1.4 },
        { name: 'Thane', lat: 19.2183, lng: 72.9781, risk: 'low', multiplier: 1.2 },
        { name: 'Vashi', lat: 19.0800, lng: 73.0100, risk: 'low', multiplier: 1.1 },
        { name: 'Navi Mumbai', lat: 19.0300, lng: 73.0200, risk: 'low', multiplier: 1.0 },
        { name: 'Sanpada', lat: 19.0400, lng: 73.0100, risk: 'low', multiplier: 1.1 },
        { name: 'Versova', lat: 19.1300, lng: 72.8200, risk: 'low', multiplier: 1.0 },
        { name: 'Lokhandwala', lat: 19.1400, lng: 72.8300, risk: 'low', multiplier: 0.9 },
        { name: 'Hill Road', lat: 19.0500, lng: 72.8400, risk: 'low', multiplier: 1.0 },
        { name: 'Mahalaxmi', lat: 18.9800, lng: 72.8200, risk: 'low', multiplier: 1.1 },
        { name: 'Vasai', lat: 19.4700, lng: 72.8000, risk: 'low', multiplier: 1.0 },
        { name: 'Virar', lat: 19.4500, lng: 72.8200, risk: 'low', multiplier: 1.1 },
        { name: 'Uran', lat: 18.8800, lng: 72.9500, risk: 'low', multiplier: 1.0 },
        { name: 'Kamothe', lat: 19.0000, lng: 73.0500, risk: 'low', multiplier: 1.1 },
        { name: 'CBD Belapur', lat: 19.0200, lng: 73.0400, risk: 'low', multiplier: 1.0 },
        { name: 'Ulhasnagar', lat: 19.2200, lng: 73.1500, risk: 'low', multiplier: 1.1 },
        { name: 'Kalyan', lat: 19.2400, lng: 73.1300, risk: 'low', multiplier: 1.2 },
        { name: 'Dombivli', lat: 19.2000, lng: 73.0900, risk: 'low', multiplier: 1.1 },
        { name: 'Panvel', lat: 19.0000, lng: 73.1100, risk: 'low', multiplier: 1.0 },
        { name: 'Nalasopara', lat: 19.4200, lng: 72.7800, risk: 'low', multiplier: 1.1 },
        { name: 'Bhayandar', lat: 19.3000, lng: 72.8500, risk: 'low', multiplier: 1.2 },
        { name: 'Mira Road', lat: 19.2800, lng: 72.8700, risk: 'low', multiplier: 1.1 },
        { name: 'Dahisar', lat: 19.2500, lng: 72.8500, risk: 'low', multiplier: 1.2 },
        { name: 'Borivali', lat: 19.2307, lng: 72.8567, risk: 'low', multiplier: 1.1 },
        { name: 'Kandivali', lat: 19.2033, lng: 72.8411, risk: 'low', multiplier: 1.2 },
        { name: 'Malad', lat: 19.1869, lng: 72.8497, risk: 'low', multiplier: 1.1 },
        { name: 'Goregaon West', lat: 19.1500, lng: 72.8400, risk: 'low', multiplier: 1.2 },
        { name: 'Goregaon East', lat: 19.1600, lng: 72.8600, risk: 'low', multiplier: 1.1 },
        { name: 'Jogeshwari', lat: 19.1400, lng: 72.8500, risk: 'low', multiplier: 1.2 },
        { name: 'Andheri West', lat: 19.1200, lng: 72.8400, risk: 'low', multiplier: 1.1 },
        { name: 'Vile Parle West', lat: 19.1100, lng: 72.8400, risk: 'low', multiplier: 1.2 },
        { name: 'Vile Parle East', lat: 19.1000, lng: 72.8500, risk: 'low', multiplier: 1.1 },
        { name: 'Santacruz West', lat: 19.0900, lng: 72.8400, risk: 'low', multiplier: 1.2 },
        { name: 'Santacruz East', lat: 19.0800, lng: 72.8500, risk: 'low', multiplier: 1.1 },
        { name: 'Vidya Vihar', lat: 19.0800, lng: 72.8900, risk: 'low', multiplier: 1.2 },
        { name: 'Nahur', lat: 19.1600, lng: 72.9200, risk: 'low', multiplier: 1.1 },
        { name: 'Mulund West', lat: 19.1600, lng: 72.9400, risk: 'low', multiplier: 1.2 },
        { name: 'Mulund East', lat: 19.1700, lng: 72.9600, risk: 'low', multiplier: 1.1 },
        { name: 'Rabale', lat: 19.1900, lng: 72.9800, risk: 'low', multiplier: 1.2 },
        { name: 'Ghansoli', lat: 19.1200, lng: 72.9900, risk: 'low', multiplier: 1.1 },
        { name: 'Turbhe', lat: 19.0500, lng: 73.0000, risk: 'low', multiplier: 1.2 },
        { name: 'Koparkhairane', lat: 19.0600, lng: 73.0000, risk: 'low', multiplier: 1.1 },
        { name: 'Airoli', lat: 19.1500, lng: 72.9900, risk: 'low', multiplier: 1.2 },
        { name: 'MIDC', lat: 19.1000, lng: 72.9800, risk: 'low', multiplier: 1.1 },
        
        // MEDIUM RISK AREAS (4-6 crimes) - Orange markers
        { name: 'Andheri', lat: 19.1136, lng: 72.8697, risk: 'medium', multiplier: 2.0 },
        { name: 'Goregaon', lat: 19.1550, lng: 72.8497, risk: 'medium', multiplier: 1.8 },
        { name: 'Chembur', lat: 19.0519, lng: 72.9000, risk: 'medium', multiplier: 1.9 },
        { name: 'Dadar', lat: 19.0176, lng: 72.8562, risk: 'medium', multiplier: 1.7 },
        { name: 'Powai', lat: 19.1176, lng: 72.9060, risk: 'medium', multiplier: 1.6 },
        { name: 'Santacruz', lat: 19.0820, lng: 72.8411, risk: 'medium', multiplier: 1.8 },
        { name: 'Worli', lat: 19.0176, lng: 72.8263, risk: 'medium', multiplier: 1.7 },
        { name: 'Mulund', lat: 19.1700, lng: 72.9500, risk: 'medium', multiplier: 1.6 },
        { name: 'Ghatkopar', lat: 19.0800, lng: 72.9100, risk: 'medium', multiplier: 1.8 },
        { name: 'Vikhroli', lat: 19.1100, lng: 72.9400, risk: 'medium', multiplier: 1.7 },
        { name: 'Bhandup West', lat: 19.1400, lng: 72.9200, risk: 'medium', multiplier: 1.6 },
        { name: 'Kanjurmarg', lat: 19.1200, lng: 72.9300, risk: 'medium', multiplier: 1.8 },
        { name: 'Sion', lat: 19.0400, lng: 72.8600, risk: 'medium', multiplier: 1.7 },
        { name: 'Matunga', lat: 19.0200, lng: 72.8500, risk: 'medium', multiplier: 1.6 },
        { name: 'Parel', lat: 19.0100, lng: 72.8400, risk: 'medium', multiplier: 1.8 },
        { name: 'Lower Parel', lat: 19.0000, lng: 72.8300, risk: 'medium', multiplier: 1.7 },
        { name: 'Byculla', lat: 18.9800, lng: 72.8300, risk: 'medium', multiplier: 1.6 },
        { name: 'Mazgaon', lat: 18.9700, lng: 72.8400, risk: 'medium', multiplier: 1.8 },
        { name: 'Dongri', lat: 18.9600, lng: 72.8300, risk: 'medium', multiplier: 1.7 },
        { name: 'Grant Road', lat: 18.9600, lng: 72.8200, risk: 'medium', multiplier: 1.6 },
        { name: 'Mumbai Central', lat: 18.9700, lng: 72.8200, risk: 'medium', multiplier: 1.8 },
        { name: 'Elphinstone Road', lat: 19.0100, lng: 72.8400, risk: 'medium', multiplier: 1.7 },
        { name: 'Prabhadevi', lat: 19.0200, lng: 72.8400, risk: 'medium', multiplier: 1.6 },
        { name: 'Matunga', lat: 19.0200, lng: 72.8500, risk: 'medium', multiplier: 1.8 },
        { name: 'Sion', lat: 19.0400, lng: 72.8600, risk: 'medium', multiplier: 1.7 },
        { name: 'Vidya Vihar', lat: 19.0800, lng: 72.8900, risk: 'medium', multiplier: 1.6 },
        { name: 'Ghatkopar', lat: 19.0800, lng: 72.9100, risk: 'medium', multiplier: 1.8 },
        { name: 'Vikhroli', lat: 19.1100, lng: 72.9400, risk: 'medium', multiplier: 1.7 },
        { name: 'Kanjurmarg', lat: 19.1200, lng: 72.9300, risk: 'medium', multiplier: 1.6 },
        { name: 'Mulund', lat: 19.1700, lng: 72.9500, risk: 'medium', multiplier: 1.8 },
        { name: 'Thane', lat: 19.2200, lng: 72.9800, risk: 'medium', multiplier: 1.7 },
        { name: 'Dombivli', lat: 19.2000, lng: 73.0900, risk: 'medium', multiplier: 1.6 },
        { name: 'Kalyan', lat: 19.2400, lng: 73.1300, risk: 'medium', multiplier: 1.8 },
        { name: 'Ulhasnagar', lat: 19.2200, lng: 73.1500, risk: 'medium', multiplier: 1.7 },
        { name: 'Ambernath', lat: 19.2100, lng: 73.1800, risk: 'medium', multiplier: 1.6 },
        { name: 'Badlapur', lat: 19.1500, lng: 73.2600, risk: 'medium', multiplier: 1.8 },
        { name: 'Karjat', lat: 19.0400, lng: 73.3200, risk: 'medium', multiplier: 1.7 },
        { name: 'Panvel', lat: 19.0000, lng: 73.1100, risk: 'medium', multiplier: 1.6 },
        { name: 'Navi Mumbai', lat: 19.0300, lng: 73.0200, risk: 'medium', multiplier: 1.8 },
        { name: 'Belapur', lat: 19.0200, lng: 73.0400, risk: 'medium', multiplier: 1.7 },
        { name: 'Nerul', lat: 19.0300, lng: 73.0200, risk: 'medium', multiplier: 1.6 },
        { name: 'Sanpada', lat: 19.0400, lng: 73.0100, risk: 'medium', multiplier: 1.8 },
        { name: 'Vashi', lat: 19.0800, lng: 73.0100, risk: 'medium', multiplier: 1.7 },
        { name: 'Turbhe', lat: 19.0500, lng: 73.0000, risk: 'medium', multiplier: 1.6 },
        { name: 'Koparkhairane', lat: 19.0600, lng: 73.0000, risk: 'medium', multiplier: 1.8 },
        { name: 'Airoli', lat: 19.1500, lng: 72.9900, risk: 'medium', multiplier: 1.7 },
        { name: 'Rabale', lat: 19.1900, lng: 72.9800, risk: 'medium', multiplier: 1.6 },
        { name: 'Ghansoli', lat: 19.1200, lng: 72.9900, risk: 'medium', multiplier: 1.8 },
        { name: 'MIDC', lat: 19.1000, lng: 72.9800, risk: 'medium', multiplier: 1.7 },
        { name: 'Dahisar', lat: 19.2500, lng: 72.8500, risk: 'medium', multiplier: 1.6 },
        { name: 'Mira Road', lat: 19.2800, lng: 72.8700, risk: 'medium', multiplier: 1.8 },
        { name: 'Bhayandar', lat: 19.3000, lng: 72.8500, risk: 'medium', multiplier: 1.7 },
        { name: 'Vasai', lat: 19.4700, lng: 72.8000, risk: 'medium', multiplier: 1.6 },
        { name: 'Virar', lat: 19.4500, lng: 72.8200, risk: 'medium', multiplier: 1.8 },
        { name: 'Nalasopara', lat: 19.4200, lng: 72.7800, risk: 'medium', multiplier: 1.7 },
        { name: 'Boisar', lat: 19.8000, lng: 72.7500, risk: 'medium', multiplier: 1.6 },
        { name: 'Palghar', lat: 19.7000, lng: 72.7700, risk: 'medium', multiplier: 1.8 },
        { name: 'Dahanu', lat: 19.9700, lng: 72.7300, risk: 'medium', multiplier: 1.7 },
        { name: 'Uran', lat: 18.8800, lng: 72.9500, risk: 'medium', multiplier: 1.6 },
        { name: 'Dronagiri', lat: 18.8500, lng: 72.9800, risk: 'medium', multiplier: 1.8 },
        { name: 'Karanjade', lat: 18.8200, lng: 73.0100, risk: 'medium', multiplier: 1.7 },
        { name: 'Kamothe', lat: 19.0000, lng: 73.0500, risk: 'medium', multiplier: 1.6 },
        { name: 'Kharghar', lat: 19.0400, lng: 73.0600, risk: 'medium', multiplier: 1.8 },
        { name: 'Seawoods', lat: 19.0200, lng: 73.0200, risk: 'medium', multiplier: 1.7 },
        { name: 'CBD Belapur', lat: 19.0200, lng: 73.0400, risk: 'medium', multiplier: 1.6 },
        { name: 'Turbhe', lat: 19.0500, lng: 73.0000, risk: 'medium', multiplier: 1.8 },
        { name: 'Koparkhairane', lat: 19.0600, lng: 73.0000, risk: 'medium', multiplier: 1.7 },
        { name: 'Airoli', lat: 19.1500, lng: 72.9900, risk: 'medium', multiplier: 1.6 },
        { name: 'Mulund East', lat: 19.1700, lng: 72.9600, risk: 'medium', multiplier: 1.8 },
        { name: 'Mulund West', lat: 19.1600, lng: 72.9400, risk: 'medium', multiplier: 1.7 },
        { name: 'Powai Lake', lat: 19.1200, lng: 72.9000, risk: 'medium', multiplier: 1.6 },
        { name: 'IIT Bombay', lat: 19.1300, lng: 72.9200, risk: 'medium', multiplier: 1.8 },
        { name: 'Hiranandani', lat: 19.1100, lng: 72.9100, risk: 'medium', multiplier: 1.7 },
        { name: 'Chandivali', lat: 19.1000, lng: 72.8900, risk: 'medium', multiplier: 1.6 },
        { name: 'Marol', lat: 19.0900, lng: 72.8800, risk: 'medium', multiplier: 1.8 },
        { name: 'Andheri East', lat: 19.1100, lng: 72.8600, risk: 'medium', multiplier: 1.7 },
        { name: 'Andheri West', lat: 19.1200, lng: 72.8400, risk: 'medium', multiplier: 1.6 },
        { name: 'Jogeshwari', lat: 19.1400, lng: 72.8500, risk: 'medium', multiplier: 1.8 },
        { name: 'Goregaon East', lat: 19.1600, lng: 72.8600, risk: 'medium', multiplier: 1.7 },
        { name: 'Goregaon West', lat: 19.1500, lng: 72.8400, risk: 'medium', multiplier: 1.6 },
        { name: 'Aarey Colony', lat: 19.1800, lng: 72.8700, risk: 'medium', multiplier: 1.8 },
        { name: 'Film City', lat: 19.2000, lng: 72.8800, risk: 'medium', multiplier: 1.7 },
        { name: 'Versova', lat: 19.1300, lng: 72.8200, risk: 'medium', multiplier: 1.6 },
        { name: 'Lokhandwala', lat: 19.1400, lng: 72.8300, risk: 'medium', multiplier: 1.8 },
        { name: 'Oshiwara', lat: 19.1500, lng: 72.8200, risk: 'medium', multiplier: 1.7 },
        { name: 'Four Bungalows', lat: 19.1600, lng: 72.8100, risk: 'medium', multiplier: 1.6 },
        { name: 'Seven Bungalows', lat: 19.1700, lng: 72.8000, risk: 'medium', multiplier: 1.8 },
        { name: 'Linking Road', lat: 19.0600, lng: 72.8300, risk: 'medium', multiplier: 1.7 },
        { name: 'Hill Road', lat: 19.0500, lng: 72.8400, risk: 'medium', multiplier: 1.6 },
        { name: 'Carter Road', lat: 19.0400, lng: 72.8300, risk: 'medium', multiplier: 1.8 },
        { name: 'Khar Danda', lat: 19.0300, lng: 72.8200, risk: 'medium', multiplier: 1.7 },
        { name: 'Santacruz East', lat: 19.0800, lng: 72.8500, risk: 'medium', multiplier: 1.6 },
        { name: 'Santacruz West', lat: 19.0900, lng: 72.8400, risk: 'medium', multiplier: 1.8 },
        { name: 'Vile Parle East', lat: 19.1000, lng: 72.8500, risk: 'medium', multiplier: 1.7 },
        { name: 'Vile Parle West', lat: 19.1100, lng: 72.8400, risk: 'medium', multiplier: 1.6 },
        { name: 'Churchgate Railway Station', lat: 18.9300, lng: 72.8200, risk: 'medium', multiplier: 1.8 },
        { name: 'Marine Lines', lat: 18.9400, lng: 72.8200, risk: 'medium', multiplier: 1.7 },
        { name: 'Charni Road', lat: 18.9500, lng: 72.8200, risk: 'medium', multiplier: 1.6 },
        { name: 'Grant Road', lat: 18.9600, lng: 72.8200, risk: 'medium', multiplier: 1.8 },
        { name: 'Mumbai Central', lat: 18.9700, lng: 72.8200, risk: 'medium', multiplier: 1.7 },
        { name: 'Mahalaxmi', lat: 18.9800, lng: 72.8200, risk: 'medium', multiplier: 1.6 },
        { name: 'Lower Parel', lat: 19.0000, lng: 72.8300, risk: 'medium', multiplier: 1.8 },
        { name: 'Elphinstone Road', lat: 19.0100, lng: 72.8400, risk: 'medium', multiplier: 1.7 },
        { name: 'Prabhadevi', lat: 19.0200, lng: 72.8400, risk: 'medium', multiplier: 1.6 },
        { name: 'Matunga', lat: 19.0200, lng: 72.8500, risk: 'medium', multiplier: 1.8 },
        { name: 'Sion', lat: 19.0400, lng: 72.8600, risk: 'medium', multiplier: 1.7 },
        { name: 'Vidya Vihar', lat: 19.0800, lng: 72.8900, risk: 'medium', multiplier: 1.6 },
        { name: 'Ghatkopar', lat: 19.0800, lng: 72.9100, risk: 'medium', multiplier: 1.8 },
        { name: 'Vikhroli', lat: 19.1100, lng: 72.9400, risk: 'medium', multiplier: 1.7 },
        { name: 'Kanjurmarg', lat: 19.1200, lng: 72.9300, risk: 'medium', multiplier: 1.6 },
        { name: 'Bhandup', lat: 19.1500, lng: 72.9300, risk: 'medium', multiplier: 1.8 },
        { name: 'Nahur', lat: 19.1600, lng: 72.9200, risk: 'medium', multiplier: 1.7 },
        { name: 'Mulund', lat: 19.1700, lng: 72.9500, risk: 'medium', multiplier: 1.6 },
        { name: 'Thane', lat: 19.2200, lng: 72.9800, risk: 'medium', multiplier: 1.8 },
        { name: 'Dombivli', lat: 19.2000, lng: 73.0900, risk: 'medium', multiplier: 1.7 },
        { name: 'Kalyan', lat: 19.2400, lng: 73.1300, risk: 'medium', multiplier: 1.6 },
        { name: 'Ulhasnagar', lat: 19.2200, lng: 73.1500, risk: 'medium', multiplier: 1.8 },
        { name: 'Ambernath', lat: 19.2100, lng: 73.1800, risk: 'medium', multiplier: 1.7 },
        { name: 'Badlapur', lat: 19.1500, lng: 73.2600, risk: 'medium', multiplier: 1.6 },
        { name: 'Karjat', lat: 19.0400, lng: 73.3200, risk: 'medium', multiplier: 1.8 },
        { name: 'Panvel', lat: 19.0000, lng: 73.1100, risk: 'medium', multiplier: 1.7 },
        { name: 'Navi Mumbai', lat: 19.0300, lng: 73.0200, risk: 'medium', multiplier: 1.6 },
        { name: 'Belapur', lat: 19.0200, lng: 73.0400, risk: 'medium', multiplier: 1.8 },
        { name: 'Nerul', lat: 19.0300, lng: 73.0200, risk: 'medium', multiplier: 1.7 },
        { name: 'Sanpada', lat: 19.0400, lng: 73.0100, risk: 'medium', multiplier: 1.6 },
        { name: 'Vashi', lat: 19.0800, lng: 73.0100, risk: 'medium', multiplier: 1.8 },
        { name: 'Turbhe', lat: 19.0500, lng: 73.0000, risk: 'medium', multiplier: 1.7 },
        { name: 'Koparkhairane', lat: 19.0600, lng: 73.0000, risk: 'medium', multiplier: 1.6 },
        { name: 'Airoli', lat: 19.1500, lng: 72.9900, risk: 'medium', multiplier: 1.8 },
        { name: 'Rabale', lat: 19.1900, lng: 72.9800, risk: 'medium', multiplier: 1.7 },
        { name: 'Ghansoli', lat: 19.1200, lng: 72.9900, risk: 'medium', multiplier: 1.6 },
        { name: 'MIDC', lat: 19.1000, lng: 72.9800, risk: 'medium', multiplier: 1.8 },
        
        // HIGH RISK AREAS (7-10 crimes) - Red markers
        { name: 'Dharavi', lat: 19.0400, lng: 72.8560, risk: 'high', multiplier: 3.5 },
        { name: 'Kurla', lat: 19.0728, lng: 72.8826, risk: 'high', multiplier: 3.0 },
        { name: 'Govandi', lat: 19.0500, lng: 72.9200, risk: 'high', multiplier: 2.8 },
        { name: 'Mankhurd', lat: 19.0400, lng: 72.9400, risk: 'high', multiplier: 2.5 },
        { name: 'Bhandup', lat: 19.1500, lng: 72.9300, risk: 'high', multiplier: 2.3 },
        { name: 'Saki Naka', lat: 19.0800, lng: 72.8700, risk: 'high', multiplier: 2.0 },
        { name: 'Andheri Railway Station', lat: 19.1200, lng: 72.8700, risk: 'high', multiplier: 2.2 },
        { name: 'Bandra Railway Station', lat: 19.0500, lng: 72.8400, risk: 'high', multiplier: 2.0 },
        { name: 'Kurla Railway Station', lat: 19.0700, lng: 72.8800, risk: 'high', multiplier: 2.5 },
        { name: 'Dadar Railway Station', lat: 19.0200, lng: 72.8500, risk: 'high', multiplier: 2.3 },
        { name: 'CST Railway Station', lat: 18.9400, lng: 72.8300, risk: 'high', multiplier: 2.1 },
        
        // CRITICAL AREAS (10+ crimes) - Dark Red markers
        { name: 'Dharavi Slums', lat: 19.0350, lng: 72.8500, risk: 'critical', multiplier: 4.5 },
        { name: 'Kurla East', lat: 19.0750, lng: 72.8850, risk: 'critical', multiplier: 4.0 },
        { name: 'Govandi Slums', lat: 19.0450, lng: 72.9250, risk: 'critical', multiplier: 3.8 },
        { name: 'Mankhurd Slums', lat: 19.0350, lng: 72.9450, risk: 'critical', multiplier: 3.5 },
        { name: 'Bhandup Slums', lat: 19.1450, lng: 72.9350, risk: 'critical', multiplier: 3.3 },
        { name: 'Saki Naka Slums', lat: 19.0750, lng: 72.8750, risk: 'critical', multiplier: 3.0 },
        { name: 'Dharavi Industrial', lat: 19.0450, lng: 72.8600, risk: 'critical', multiplier: 3.2 },
        { name: 'Kurla Industrial', lat: 19.0700, lng: 72.8900, risk: 'critical', multiplier: 3.1 },
        { name: 'Govandi Industrial', lat: 19.0550, lng: 72.9300, risk: 'critical', multiplier: 3.0 },
        { name: 'Mankhurd Industrial', lat: 19.0450, lng: 72.9500, risk: 'critical', multiplier: 2.8 },
        { name: 'Bhandup Industrial', lat: 19.1550, lng: 72.9400, risk: 'critical', multiplier: 2.6 },
        { name: 'Saki Naka Industrial', lat: 19.0850, lng: 72.8800, risk: 'critical', multiplier: 2.4 }
      ];
      
      // Comprehensive crime types with realistic descriptions (expanded for diversity)
      const crimeTypes = [
        { type: 'assault', severity: 'high', descriptions: ['Physical assault reported', 'Violent altercation', 'Street fight incident', 'Physical harassment', 'Bar fight', 'Road rage incident'] },
        { type: 'theft', severity: 'medium', descriptions: ['Mobile phone stolen', 'Wallet pickpocketed', 'Vehicle break-in', 'Bag snatching incident', 'Bike theft', 'Car theft', 'Laptop stolen'] },
        { type: 'harassment', severity: 'medium', descriptions: ['Verbal harassment', 'Street harassment', 'Inappropriate behavior', 'Unwanted advances', 'Workplace harassment', 'Online harassment'] },
        { type: 'stalking', severity: 'high', descriptions: ['Stalking incident reported', 'Following behavior', 'Persistent harassment', 'Unwanted surveillance', 'Cyber stalking', 'Obsessive behavior'] },
        { type: 'chain_snatching', severity: 'high', descriptions: ['Chain snatching incident', 'Jewelry theft', 'Gold chain stolen', 'Snatch and run', 'Necklace theft', 'Bangle snatching'] },
        { type: 'eve_teasing', severity: 'medium', descriptions: ['Eve teasing reported', 'Inappropriate comments', 'Street harassment', 'Unwanted attention', 'Catcalling', 'Lewd gestures'] },
        { type: 'pickpocketing', severity: 'medium', descriptions: ['Pickpocketing incident', 'Wallet stolen', 'Phone pickpocketed', 'Theft in crowded area', 'Train pickpocketing', 'Bus theft'] },
        { type: 'fraud', severity: 'low', descriptions: ['Online fraud', 'Credit card fraud', 'Identity theft', 'Financial scam', 'ATM fraud', 'Insurance fraud', 'Job scam'] },
        { type: 'vandalism', severity: 'low', descriptions: ['Property vandalism', 'Graffiti incident', 'Damage to property', 'Destruction of property', 'Car vandalism', 'Public property damage'] },
        { type: 'robbery', severity: 'high', descriptions: ['Armed robbery', 'Street robbery', 'Snatch robbery', 'Robbery at gunpoint', 'Bank robbery', 'Shop robbery', 'Home invasion'] },
        { type: 'murder', severity: 'critical', descriptions: ['Homicide reported', 'Murder case', 'Fatal assault', 'Death due to violence', 'Honor killing', 'Gang violence'] },
        { type: 'rape', severity: 'critical', descriptions: ['Sexual assault', 'Rape case reported', 'Sexual violence', 'Criminal assault', 'Date rape', 'Gang rape'] },
        { type: 'domestic_violence', severity: 'high', descriptions: ['Domestic violence', 'Family dispute', 'Spousal abuse', 'Domestic altercation', 'Child abuse', 'Elder abuse'] },
        { type: 'kidnapping', severity: 'critical', descriptions: ['Kidnapping attempt', 'Abduction case', 'Missing person', 'Forced confinement', 'Child abduction', 'Ransom demand'] },
        { type: 'burglary', severity: 'medium', descriptions: ['House break-in', 'Burglary attempt', 'Property theft', 'Unauthorized entry', 'Office burglary', 'Warehouse theft'] },
        { type: 'drug_trafficking', severity: 'high', descriptions: ['Drug dealing', 'Narcotics trafficking', 'Substance abuse', 'Drug possession', 'Drug manufacturing', 'Drug distribution'] },
        { type: 'cyber_crime', severity: 'medium', descriptions: ['Hacking incident', 'Data breach', 'Cyber attack', 'Online fraud', 'Phishing scam', 'Malware attack'] },
        { type: 'human_trafficking', severity: 'critical', descriptions: ['Human trafficking', 'Forced labor', 'Sex trafficking', 'Child trafficking', 'Modern slavery', 'Exploitation'] },
        { type: 'extortion', severity: 'high', descriptions: ['Extortion attempt', 'Blackmail', 'Protection money', 'Ransom demand', 'Threats for money', 'Intimidation'] },
        { type: 'arson', severity: 'high', descriptions: ['Arson attack', 'Deliberate fire', 'Property arson', 'Vehicle arson', 'Insurance fraud fire', 'Revenge arson'] },
        { type: 'weapon_possession', severity: 'high', descriptions: ['Illegal weapon', 'Knife attack', 'Gun possession', 'Weapon brandishing', 'Armed threat', 'Weapon smuggling'] },
        { type: 'public_disorder', severity: 'medium', descriptions: ['Public disturbance', 'Rioting', 'Unlawful assembly', 'Public intoxication', 'Disorderly conduct', 'Crowd violence'] },
        { type: 'corruption', severity: 'medium', descriptions: ['Bribery', 'Corruption case', 'Embezzlement', 'Graft', 'Kickback scheme', 'Public corruption'] },
        { type: 'counterfeiting', severity: 'low', descriptions: ['Counterfeit currency', 'Fake documents', 'Forgery', 'Identity fraud', 'Fake certificates', 'Document forgery'] }
      ];
      
      // Clear existing Mumbai data (by coordinates)
      db.run('DELETE FROM crime_reports WHERE latitude BETWEEN 18.9 AND 19.32 AND longitude BETWEEN 72.8 AND 72.95', (err) => {
        if (err) {
          console.error('❌ Error clearing data:', err.message);
          reject(err);
          return;
        }
        
        console.log('🗑️ Cleared existing Mumbai data');
        
        // Generate 300+ crime incidents for past 10 days with realistic distribution
        const crimes = [];
        const startDate = new Date();
        startDate.setDate(startDate.getDate() - 10);
        
        // Calculate total crimes based on area multipliers (targeting ~15,000+ crimes for colorful distribution)
        const totalCrimes = Math.floor(mumbaiAreas.reduce((sum, area) => sum + (area.multiplier * 150), 0));
        console.log(`🎯 Generating ~${totalCrimes} crime incidents across ${mumbaiAreas.length} areas`);
        
        let crimeId = 1;
        
        for (const area of mumbaiAreas) {
          // Number of crimes for this area based on multiplier (adjusted for colorful distribution)
          const crimesForArea = Math.floor(area.multiplier * 150);
          
          for (let i = 0; i < crimesForArea; i++) {
            const crimeType = crimeTypes[Math.floor(Math.random() * crimeTypes.length)];
            
            // Add realistic coordinate variation within area
            const lat = area.lat + (Math.random() - 0.5) * 0.008;
            const lng = area.lng + (Math.random() - 0.5) * 0.008;
            
            // Random date within past 10 days
            const randomDays = Math.floor(Math.random() * 10);
            const crimeDate = new Date(startDate);
            crimeDate.setDate(crimeDate.getDate() + randomDays);
            
            // More realistic time distribution (more crimes in evening/night)
            let hour;
            const timeRand = Math.random();
            if (timeRand < 0.3) hour = Math.floor(Math.random() * 6) + 18; // 6 PM - 12 AM
            else if (timeRand < 0.5) hour = Math.floor(Math.random() * 6) + 12; // 12 PM - 6 PM
            else if (timeRand < 0.7) hour = Math.floor(Math.random() * 6) + 6; // 6 AM - 12 PM
            else hour = Math.floor(Math.random() * 6); // 12 AM - 6 AM
            
            const minute = Math.floor(Math.random() * 60);
            const timestamp = `${crimeDate.toISOString().split('T')[0]} ${hour.toString().padStart(2, '0')}:${minute.toString().padStart(2, '0')}:00`;
            
            // Select random description for this crime type
            const description = crimeType.descriptions[Math.floor(Math.random() * crimeType.descriptions.length)];
            
            crimes.push({
              user_id: `mumbai-${crimeId++}`,
              latitude: lat,
              longitude: lng,
              crime_type: crimeType.type,
              description: `${description} in ${area.name}`,
              timestamp: timestamp,
              area: area.name,
              severity: crimeType.severity
            });
          }
        }
        
        console.log(`📊 Generated ${crimes.length} crimes across ${mumbaiAreas.length} areas`);
        
        // Insert crimes one by one
        let inserted = 0;
        const insertCrime = (crime) => {
          return new Promise((resolve, reject) => {
            db.run(
              'INSERT INTO crime_reports (user_id, latitude, longitude, crime_type, description, timestamp) VALUES (?, ?, ?, ?, ?, ?)',
              [crime.user_id, crime.latitude, crime.longitude, crime.crime_type, crime.description, crime.timestamp],
              function(err) {
                if (err) {
                  reject(err);
                } else {
                  resolve();
                }
              }
            );
          });
        };
        
        // Insert all crimes
        const insertAll = async () => {
          for (const crime of crimes) {
            await insertCrime(crime);
            inserted++;
            if (inserted % 100 === 0) {
              console.log(`📊 Inserted ${inserted}/${crimes.length} crimes...`);
            }
          }
          
          console.log(`✅ Successfully inserted ${inserted} Mumbai crime incidents`);
          
          // Show crime distribution by area
          const areaStats = {};
          crimes.forEach(crime => {
            areaStats[crime.area] = (areaStats[crime.area] || 0) + 1;
          });
          
          console.log('📈 Crime distribution by area:');
          Object.entries(areaStats)
            .sort(([,a], [,b]) => b - a)
            .slice(0, 10)
            .forEach(([area, count]) => {
              console.log(`   ${area}: ${count} crimes`);
            });
          
          // Create heatmap data table
          db.run(`
            CREATE TABLE IF NOT EXISTS mumbai_heatmap_data (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              latitude REAL NOT NULL,
              longitude REAL NOT NULL,
              crime_density REAL NOT NULL,
              dominant_crime_type TEXT,
              safety_score INTEGER NOT NULL,
              area TEXT NOT NULL,
              grid_size REAL DEFAULT 0.01,
              created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )
          `, (err) => {
            if (err) {
              console.error('❌ Error creating heatmap table:', err.message);
              reject(err);
              return;
            }
            
            console.log('✅ Created mumbai_heatmap_data table');
            
            // Generate heatmap data
            generateHeatmapData(db, mumbaiAreas).then(() => {
              db.close((err) => {
                if (err) {
                  console.error('❌ Error closing database:', err.message);
                } else {
                  console.log('✅ Database connection closed');
                }
                resolve();
              });
            }).catch(reject);
          });
        };
        
        insertAll().catch(reject);
      });
    });
  });
}

// Generate heatmap data
async function generateHeatmapData(db, mumbaiAreas) {
  return new Promise((resolve, reject) => {
    console.log('🗺️ Generating heatmap data...');
    
    // Clear existing heatmap data
    db.run('DELETE FROM mumbai_heatmap_data', (err) => {
      if (err) {
        reject(err);
        return;
      }
      
      // Create grid-based heatmap
      const gridSize = 0.01; // 1km grid
      const mumbaiBounds = {
        north: 19.32,
        south: 18.9,
        east: 72.95,
        west: 72.8
      };
      
      let heatmapPoints = 0;
      
      // Generate grid points
      for (let lat = mumbaiBounds.south; lat <= mumbaiBounds.north; lat += gridSize) {
        for (let lng = mumbaiBounds.west; lng <= mumbaiBounds.east; lng += gridSize) {
          // Count crimes in this grid cell
          db.get(
            'SELECT COUNT(*) as count, GROUP_CONCAT(crime_type) as crimes FROM crime_reports WHERE latitude >= ? AND latitude < ? AND longitude >= ? AND longitude < ?',
            [lat, lat + gridSize, lng, lng + gridSize],
            (err, row) => {
              if (err) {
                console.error('❌ Error counting crimes:', err.message);
                return;
              }
              
              if (row.count > 0) {
                // Find dominant crime type
                const crimes = row.crimes.split(',');
                const crimeCounts = {};
                crimes.forEach(crime => {
                  crimeCounts[crime] = (crimeCounts[crime] || 0) + 1;
                });
                const dominantCrime = Object.keys(crimeCounts).reduce((a, b) => 
                  crimeCounts[a] > crimeCounts[b] ? a : b
                );
                
                // Calculate safety score
                const safetyScore = Math.max(0, 100 - (row.count * 5));
                
                // Find closest area
                let closestArea = 'Mumbai';
                let minDistance = Infinity;
                mumbaiAreas.forEach(area => {
                  const distance = Math.sqrt(
                    Math.pow(lat - area.lat, 2) + Math.pow(lng - area.lng, 2)
                  );
                  if (distance < minDistance) {
                    minDistance = distance;
                    closestArea = area.name;
                  }
                });
                
                // Insert heatmap point
                db.run(
                  'INSERT INTO mumbai_heatmap_data (latitude, longitude, crime_density, dominant_crime_type, safety_score, area, grid_size) VALUES (?, ?, ?, ?, ?, ?, ?)',
                  [lat, lng, row.count, dominantCrime, safetyScore, closestArea, gridSize],
                  (err) => {
                    if (err) {
                      console.error('❌ Error inserting heatmap point:', err.message);
                    } else {
                      heatmapPoints++;
                    }
                  }
                );
              }
            }
          );
        }
      }
      
      // Wait a bit for all queries to complete
      setTimeout(() => {
        console.log(`✅ Generated ${heatmapPoints} heatmap data points`);
        resolve();
      }, 2000);
    });
  });
}

// Run the script
if (require.main === module) {
  addMumbaiCrimeData()
    .then(() => {
      console.log('🎉 Mumbai crime data collection completed successfully!');
      console.log('📊 Ready to generate heatmap visualization!');
      process.exit(0);
    })
    .catch((error) => {
      console.error('💥 Script failed:', error);
      process.exit(1);
    });
}

module.exports = { addMumbaiCrimeData };
