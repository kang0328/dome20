import sqlite3
import json
from http.server import HTTPServer, BaseHTTPRequestHandler
from urllib.parse import urlparse, parse_qs
from datetime import datetime, date

DB_NAME = 'plants.db'

def init_db():
    conn = sqlite3.connect(DB_NAME)
    c = conn.cursor()
    c.execute('''CREATE TABLE IF NOT EXISTS plants
                 (id INTEGER PRIMARY KEY AUTOINCREMENT,
                  name TEXT NOT NULL,
                  species TEXT,
                  water_interval INTEGER NOT NULL,
                  fertilize_interval INTEGER NOT NULL,
                  created_at TEXT NOT NULL)''')
    c.execute('''CREATE TABLE IF NOT EXISTS care_logs
                 (id INTEGER PRIMARY KEY AUTOINCREMENT,
                  plant_id INTEGER NOT NULL,
                  care_type TEXT NOT NULL,
                  care_date TEXT NOT NULL,
                  notes TEXT,
                  FOREIGN KEY (plant_id) REFERENCES plants(id))''')
    conn.commit()
    conn.close()

def get_db_connection():
    conn = sqlite3.connect(DB_NAME)
    conn.row_factory = sqlite3.Row
    return conn

class PlantCareHandler(BaseHTTPRequestHandler):
    def _set_headers(self, content_type='application/json', status_code=200):
        self.send_response(status_code)
        self.send_header('Content-type', content_type)
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type')
        self.end_headers()

    def do_OPTIONS(self):
        self._set_headers()

    def do_GET(self):
        parsed = urlparse(self.path)
        path = parsed.path

        if path == '/' or path == '/index.html':
            self._serve_file('index.html', 'text/html')
        elif path == '/style.css':
            self._serve_file('style.css', 'text/css')
        elif path == '/app.js':
            self._serve_file('app.js', 'application/javascript')
        elif path == '/api/plants':
            self._get_plants()
        elif path.startswith('/api/plants/'):
            plant_id = path.split('/')[-1]
            if path.endswith('/logs'):
                self._get_plant_logs(plant_id)
            else:
                self._get_plant(plant_id)
        else:
            self._set_headers(status_code=404)
            self.wfile.write(json.dumps({'error': 'Not found'}).encode())

    def _serve_file(self, filename, content_type):
        try:
            with open(filename, 'r', encoding='utf-8') as f:
                content = f.read()
            self._set_headers(content_type=content_type)
            self.wfile.write(content.encode('utf-8'))
        except FileNotFoundError:
            self._set_headers(status_code=404)
            self.wfile.write(b'File not found')

    def _get_plants(self):
        conn = get_db_connection()
        c = conn.cursor()
        c.execute('SELECT * FROM plants ORDER BY created_at DESC')
        plants = [dict(row) for row in c.fetchall()]
        
        today = date.today()
        for plant in plants:
            c.execute('''SELECT care_date FROM care_logs 
                         WHERE plant_id = ? AND care_type = 'water' 
                         ORDER BY care_date DESC LIMIT 1''', (plant['id'],))
            last_water = c.fetchone()
            if last_water:
                last_water_date = datetime.strptime(last_water['care_date'], '%Y-%m-%d').date()
                days_since = (today - last_water_date).days
                plant['days_since_water'] = days_since
                plant['needs_water'] = days_since >= plant['water_interval']
                plant['last_water_date'] = last_water['care_date']
            else:
                plant['days_since_water'] = None
                plant['needs_water'] = True
                plant['last_water_date'] = None
        conn.close()
        self._set_headers()
        self.wfile.write(json.dumps(plants, ensure_ascii=False).encode())

    def _get_plant(self, plant_id):
        conn = get_db_connection()
        c = conn.cursor()
        c.execute('SELECT * FROM plants WHERE id = ?', (plant_id,))
        plant = c.fetchone()
        conn.close()
        if plant:
            self._set_headers()
            self.wfile.write(json.dumps(dict(plant), ensure_ascii=False).encode())
        else:
            self._set_headers(status_code=404)
            self.wfile.write(json.dumps({'error': 'Plant not found'}).encode())

    def _get_plant_logs(self, plant_id):
        conn = get_db_connection()
        c = conn.cursor()
        c.execute('''SELECT * FROM care_logs 
                     WHERE plant_id = ? 
                     ORDER BY care_date DESC, id DESC''', (plant_id,))
        logs = [dict(row) for row in c.fetchall()]
        conn.close()
        self._set_headers()
        self.wfile.write(json.dumps(logs, ensure_ascii=False).encode())

    def do_POST(self):
        parsed = urlparse(self.path)
        path = parsed.path

        if path == '/api/plants':
            self._add_plant()
        elif path == '/api/logs':
            self._add_log()
        else:
            self._set_headers(status_code=404)
            self.wfile.write(json.dumps({'error': 'Not found'}).encode())

    def _add_plant(self):
        content_length = int(self.headers['Content-Length'])
        post_data = self.rfile.read(content_length)
        data = json.loads(post_data.decode('utf-8'))
        
        conn = get_db_connection()
        c = conn.cursor()
        c.execute('''INSERT INTO plants (name, species, water_interval, fertilize_interval, created_at)
                     VALUES (?, ?, ?, ?, ?)''',
                  (data['name'], data.get('species', ''), 
                   data['water_interval'], data['fertilize_interval'],
                   datetime.now().isoformat()))
        conn.commit()
        plant_id = c.lastrowid
        conn.close()
        
        self._set_headers(status_code=201)
        self.wfile.write(json.dumps({'id': plant_id, 'success': True}).encode())

    def _add_log(self):
        content_length = int(self.headers['Content-Length'])
        post_data = self.rfile.read(content_length)
        data = json.loads(post_data.decode('utf-8'))
        
        conn = get_db_connection()
        c = conn.cursor()
        c.execute('''INSERT INTO care_logs (plant_id, care_type, care_date, notes)
                     VALUES (?, ?, ?, ?)''',
                  (data['plant_id'], data['care_type'], 
                   data.get('care_date', date.today().isoformat()),
                   data.get('notes', '')))
        conn.commit()
        log_id = c.lastrowid
        conn.close()
        
        self._set_headers(status_code=201)
        self.wfile.write(json.dumps({'id': log_id, 'success': True}).encode())

    def do_DELETE(self):
        parsed = urlparse(self.path)
        path = parsed.path
        
        if path.startswith('/api/plants/'):
            plant_id = path.split('/')[-1]
            self._delete_plant(plant_id)
        else:
            self._set_headers(status_code=404)
            self.wfile.write(json.dumps({'error': 'Not found'}).encode())

    def _delete_plant(self, plant_id):
        conn = get_db_connection()
        c = conn.cursor()
        c.execute('DELETE FROM care_logs WHERE plant_id = ?', (plant_id,))
        c.execute('DELETE FROM plants WHERE id = ?', (plant_id,))
        conn.commit()
        conn.close()
        self._set_headers()
        self.wfile.write(json.dumps({'success': True}).encode())

    def log_message(self, format, *args):
        pass

def run(server_class=HTTPServer, handler_class=PlantCareHandler, port=8080):
    init_db()
    server_address = ('', port)
    httpd = server_class(server_address, handler_class)
    print(f'植物养护日志服务已启动: http://localhost:{port}')
    httpd.serve_forever()

if __name__ == '__main__':
    run()
