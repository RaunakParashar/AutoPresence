# 📍 AutoPresence — Smart GPS Classroom Attendance System

**AutoPresence** is a real-time, geofenced classroom attendance web application built with **Vanilla JavaScript**, **Firebase (Auth & Firestore)**, and **Web3Forms**. It enables teachers to lock a physical classroom's GPS coordinates and automatically tracks whether students remain inside the designated radius throughout the lecture.

---

## ✨ Key Features

### 👨‍🏫 Teacher Dashboard
* **Secure Authentication:** Teacher access protected via Firebase Authentication (`login.html`).
* **6-Second GPS Calibration:** Samples multiple satellite readings to lock the sharpest possible classroom coordinates and accuracy radius (`10m` – `50m`).
* **Real-Time Attendance Table:** Live monitoring of every student's distance from the classroom and status (`Present`, `Left Class`, or `Stopped`).
* **Instant Leave Alerts:** Triggers an on-screen alert banner, an audible Web Audio beep, and an automated email notification when a student exits the classroom boundary.

### 🎓 Student Live Tracking
* **Zero-Setup Check-In:** Students enter their Name and Roll Number / Email to start live GPS tracking.
* **Indoor GPS Smoothing:** Filters out inaccurate Wi-Fi/cell-tower spikes (`> 50m` error) and averages recent valid coordinates to prevent false boundary jumps.
* **Debounced Leave Detection:** Requires consecutive out-of-range pings before marking a student as `Left Class`, preventing false alarms.

### ⚡ Performance & UI
* **Optimized Firestore Writes:** Throttles database updates (syncs on status change, `>= 3m` movement, or every `15s`) to minimize Firebase read/write usage.
* **Dark & Light Mode:** Persistent theme switcher saved in `localStorage`.

---

## 🛠️ Tech Stack
* **Frontend:** HTML5, CSS3, JavaScript (ES6+ Modules)
* **Backend & Database:** Firebase Authentication, Cloud Firestore (`v10.12.2`)
* **APIs:** Browser Geolocation API, Web Audio API, [Web3Forms API](https://web3forms.com/) (Email Alerts)

---

## 📂 Project Structure
```text
├── index.html      # Main Student & Teacher interface
├── login.html      # Teacher login portal
├── style.css       # Styling and Dark/Light theme rules
├── script.js       # Core GPS tracking, geofencing, and Firebase logic
├── firebase.js     # Firebase project configuration (firebaseConfig)
└── README.md       # Project documentation
```

---

## 🚀 Setup & Installation

### 1. Clone the Repository
```bash
git clone https://github.com/your-username/autopresence.git
cd autopresence
```

### 2. Configure Firebase
1. Create a project in the [Firebase Console](https://console.firebase.google.com/).
2. Enable **Authentication** (Email/Password or Google Sign-In) and **Cloud Firestore**.
3. Create a `firebase.js` file in the root directory and add your config:

```javascript
export const firebaseConfig = {
  apiKey: "YOUR_API_KEY",
  authDomain: "YOUR_PROJECT_ID.firebaseapp.com",
  projectId: "YOUR_PROJECT_ID",
  storageBucket: "YOUR_PROJECT_ID.appspot.com",
  messagingSenderId: "YOUR_SENDER_ID",
  appId: "YOUR_APP_ID"
};
```

### 3. Configure Email Alerts (Web3Forms)
1. Get a free access key from [Web3Forms](https://web3forms.com/).
2. Open `script.js` and update `WEB3FORMS_KEY` inside the `CONFIG` object:

```javascript
const CONFIG = {
  WEB3FORMS_KEY: "YOUR_WEB3FORMS_ACCESS_KEY",
  // ...
};
```

### 4. Run Locally
Because `script.js` uses ES Modules (`import`), run the project using a local server (such as VS Code **Live Server**) rather than opening `index.html` directly via `file://`.

---

## 📖 How to Use

1. **Teacher Setup:**
   * Open the app and switch to **Teacher Mode** (log in via `login.html`).
   * Stand inside the classroom using a smartphone with **Precise Location** enabled.
   * Select the desired radius and click **Lock Current GPS as Classroom**.
2. **Student Check-In:**
   * Open the app in **Student Mode**, enter your **Name** and **Roll No / Email**, and tap **Start Tracking**.
   * Keep the browser tab active during class. Tap **Stop Tracking** once the lecture ends.

---

## 💡 Best Practices for Accurate GPS
* **Use a Mobile Device for Locking:** Laptops lack dedicated GPS chips and rely on Wi-Fi/IP positioning, which can be inaccurate by several hundred meters.
* **Enable High Accuracy:** Ensure **Google Location Accuracy / Precise Location** is turned on in phone settings.
