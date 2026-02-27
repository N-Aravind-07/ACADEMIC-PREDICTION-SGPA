import os
import sqlite3
import pandas as pd
from flask import Flask, render_template, request, jsonify
from model import generate_sample_data, train_and_compare_models, predict_sgpa

app = Flask(__name__)

DB_PATH = 'dataset/predictions.db'

def init_db():
    os.makedirs('dataset', exist_ok=True)
    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()
    c.execute('''
        CREATE TABLE IF NOT EXISTS history (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            screen_time REAL,
            study_hours REAL,
            sleep_hours REAL,
            social_media REAL,
            gaming REAL,
            attendance REAL,
            predicted_sgpa REAL,
            category TEXT,
            timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
        )
    ''')
    conn.commit()
    conn.close()

# Initialize Database and Data
if not os.path.exists('dataset/sample.csv'):
    generate_sample_data()
init_db()

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/predict', methods=['POST'])
def predict():
    try:
        data = request.json
        features = {
            'Screen_Time': float(data['screen_time']),
            'Study_Hours': float(data['study_hours']),
            'Sleep_Hours': float(data['sleep_hours']),
            'Social_Media': float(data['social_media']),
            'Gaming_Hours': float(data['gaming']),
            'Attendance': float(data['attendance'])
        }
        
        sgpa = predict_sgpa(features)
        
        # Categorization
        if sgpa >= 8.5:
            category = 'Excellent'
        elif sgpa >= 7.0:
            category = 'Good'
        elif sgpa >= 6.0:
            category = 'Average'
        else:
            category = 'Needs Improvement'
            
        # Recommendation
        rec = "Keep up the great work!"
        if sgpa < 8.5:
            # Assuming linear regression, we can find out how to improve.
            rec = f"To improve your SGPA, consider reducing screen time and increasing study hours."
            
        # Add a goal prediction metric based on an arbitrary rule (can use coef later)
        goal_sgpa = 8.5
        required_reduction = 0.0
        if sgpa < goal_sgpa:
            # Simple heuristic
            diff = goal_sgpa - sgpa
            # If screen time coefficient is negative (e.g. -0.1), reduction of 1 hr increases SGPA by 0.1
            # Assuming -0.1 coefficient for screen_time
            required_reduction = diff / 0.1
        
        goal_msg = ""
        if required_reduction > 0:
             # Just an estimate, cap screen time reduction logically
             goal_msg = f"To reach SGPA 8.5, reduce your screen time by roughly {round(required_reduction, 1)} hours."

        # Save to DB
        conn = sqlite3.connect(DB_PATH)
        c = conn.cursor()
        c.execute('''
            INSERT INTO history (screen_time, study_hours, sleep_hours, social_media, gaming, attendance, predicted_sgpa, category)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ''', (features['Screen_Time'], features['Study_Hours'], features['Sleep_Hours'], 
              features['Social_Media'], features['Gaming_Hours'], features['Attendance'], 
              sgpa, category))
        conn.commit()
        conn.close()

        return jsonify({
            'sgpa': round(sgpa, 2),
            'category': category,
            'recommendation': rec,
            'goal_prediction': goal_msg
        })
    except Exception as e:
        return jsonify({'error': str(e)}), 400

@app.route('/api/history', methods=['GET'])
def get_history():
    conn = sqlite3.connect(DB_PATH)
    df = pd.read_sql_query("SELECT * FROM history ORDER BY timestamp DESC LIMIT 50", conn)
    conn.close()
    return jsonify(df.to_dict(orient='records'))

@app.route('/api/dataset', methods=['GET'])
def get_dataset():
    if os.path.exists('dataset/sample.csv'):
        df = pd.read_csv('dataset/sample.csv').head(100)
        return jsonify(df.to_dict(orient='records'))
    return jsonify([])

@app.route('/api/metrics', methods=['GET'])
def get_metrics():
    # Cache metrics logically to avoid retraining on every request (for simplicity here, generate or use saved)
    res = train_and_compare_models()
    return jsonify(res)

@app.route('/api/upload', methods=['POST'])
def upload_dataset():
    if 'file' not in request.files:
        return jsonify({'error': 'No file part'}), 400
    file = request.files['file']
    if file.filename == '':
        return jsonify({'error': 'No selected file'}), 400
    if file and file.filename.endswith('.csv'):
        file.save('dataset/sample.csv')
        # Retrain models logically
        train_and_compare_models()
        return jsonify({'message': 'Dataset uploaded and models retrained successfully!'})
    return jsonify({'error': 'Invalid file format. Please upload CSV.'}), 400


if __name__ == '__main__':
    port = int(os.environ.get('PORT', 5001))
    app.run(host='0.0.0.0', port=port, debug=True)
