#!/bin/bash

# SafeHER Database Backup Script
# Creates a complete backup of the SQLite database with heatmap data

PROJECT_DIR="/Users/shilpi.mittal/IdeaProjects/safeHER"
BACKUP_DIR="$PROJECT_DIR/database_backups"
TIMESTAMP=$(date +%Y%m%d_%H%M%S)
DB_FILE="$PROJECT_DIR/women_safety.db"

echo "🗄️  SafeHER Database Backup Script"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""

# Create backup directory if it doesn't exist
mkdir -p "$BACKUP_DIR"

# Check if database exists
if [ ! -f "$DB_FILE" ]; then
    echo "❌ Error: Database file not found at $DB_FILE"
    exit 1
fi

echo "📊 Database Information:"
echo "   File: women_safety.db"
echo "   Size: $(du -h "$DB_FILE" | cut -f1)"
echo ""

# Get data counts
echo "📈 Data Summary:"
HEATMAP_COUNT=$(sqlite3 "$DB_FILE" "SELECT COUNT(*) FROM mumbai_heatmap_data;" 2>/dev/null || echo "0")
CRIME_COUNT=$(sqlite3 "$DB_FILE" "SELECT COUNT(*) FROM crime_reports;" 2>/dev/null || echo "0")
echo "   Heatmap Points: $HEATMAP_COUNT"
echo "   Crime Reports: $CRIME_COUNT"
echo ""

# 1. Copy database file
echo "📦 Creating database copy..."
cp "$DB_FILE" "$BACKUP_DIR/women_safety_$TIMESTAMP.db"
echo "   ✓ Saved: women_safety_$TIMESTAMP.db"

# 2. Export to SQL
echo "📝 Exporting to SQL format..."
sqlite3 "$DB_FILE" .dump > "$BACKUP_DIR/women_safety_$TIMESTAMP.sql"
echo "   ✓ Saved: women_safety_$TIMESTAMP.sql"

# 3. Export heatmap data separately
echo "🗺️  Exporting heatmap data..."
sqlite3 "$DB_FILE" <<EOF > "$BACKUP_DIR/heatmap_data_$TIMESTAMP.sql"
.mode insert mumbai_heatmap_data
SELECT * FROM mumbai_heatmap_data;
EOF
echo "   ✓ Saved: heatmap_data_$TIMESTAMP.sql"

# 4. Export crime reports separately
echo "🚨 Exporting crime reports..."
sqlite3 "$DB_FILE" <<EOF > "$BACKUP_DIR/crime_reports_$TIMESTAMP.sql"
.mode insert crime_reports
SELECT * FROM crime_reports;
EOF
echo "   ✓ Saved: crime_reports_$TIMESTAMP.sql"

# 5. Create a CSV export for analysis
echo "📊 Creating CSV exports..."
sqlite3 "$DB_FILE" <<EOF
.headers on
.mode csv
.output $BACKUP_DIR/heatmap_data_$TIMESTAMP.csv
SELECT * FROM mumbai_heatmap_data;
.output $BACKUP_DIR/crime_reports_$TIMESTAMP.csv
SELECT * FROM crime_reports;
EOF
echo "   ✓ Saved: heatmap_data_$TIMESTAMP.csv"
echo "   ✓ Saved: crime_reports_$TIMESTAMP.csv"

# 6. Create a summary file
echo "📄 Creating backup summary..."
cat > "$BACKUP_DIR/backup_summary_$TIMESTAMP.txt" <<EOF
SafeHER Database Backup Summary
================================
Backup Date: $(date)
Database File: women_safety.db
Database Size: $(du -h "$DB_FILE" | cut -f1)

Data Counts:
- Heatmap Points: $HEATMAP_COUNT
- Crime Reports: $CRIME_COUNT

Files Created:
1. women_safety_$TIMESTAMP.db (SQLite database copy)
2. women_safety_$TIMESTAMP.sql (Full SQL export)
3. heatmap_data_$TIMESTAMP.sql (Heatmap INSERT statements)
4. crime_reports_$TIMESTAMP.sql (Crime reports INSERT statements)
5. heatmap_data_$TIMESTAMP.csv (Heatmap CSV for analysis)
6. crime_reports_$TIMESTAMP.csv (Crime reports CSV for analysis)

Restore Instructions:
---------------------
To restore the full database:
  sqlite3 new_database.db < women_safety_$TIMESTAMP.sql

To restore specific tables:
  sqlite3 database.db < heatmap_data_$TIMESTAMP.sql

To copy database file:
  cp women_safety_$TIMESTAMP.db women_safety.db
EOF

echo "   ✓ Saved: backup_summary_$TIMESTAMP.txt"
echo ""

# Calculate total backup size
BACKUP_SIZE=$(du -sh "$BACKUP_DIR" | cut -f1)

echo "✅ Backup Complete!"
echo ""
echo "📂 Backup Location: $BACKUP_DIR"
echo "💾 Total Backup Size: $BACKUP_SIZE"
echo ""
echo "Files Created:"
ls -lh "$BACKUP_DIR" | grep "$TIMESTAMP" | awk '{print "   - " $9 " (" $5 ")"}'
echo ""
echo "🔄 To restore, see: backup_summary_$TIMESTAMP.txt"

