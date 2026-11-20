// Select HTML Elements
const statusBox = document.getElementById("status-box");
const distanceSpan = document.getElementById("distance");
const setClassBtn = document.getElementById("set-class-btn");
const startBtn = document.getElementById("start-btn");
const logList = document.getElementById("log-list");

// Variables
let classLat = null;
let classLng = null;
let isInside = null;
let watchId = null;

// Request Browser Notification Permission on page load
document.addEventListener("DOMContentLoaded", () => {
  if ("Notification" in window) {
    if (
      Notification.permission !== "granted" &&
      Notification.permission !== "denied"
    ) {
      Notification.requestPermission();
    }
  }
});

// Helper Function: Add a new message to the Attendance Log
function addLog(message) {
  const li = document.createElement("li");
  const time = new Date().toLocaleTimeString();
  li.textContent = `[${time}] ${message}`;
  logList.prepend(li);
}

// Function to Trigger Browser Push Notification
function sendNotification(title, bodyText) {
  if ("Notification" in window && Notification.permission === "granted") {
    new Notification(title, {
      body: bodyText,
      icon: "https://cdn-icons-png.flaticon.com/512/3177/3177440.png",
    });
  }
}

// Button 1: Set current location as the Classroom
setClassBtn.addEventListener("click", () => {
  if (!navigator.geolocation) {
    alert("Your browser does not support GPS!");
    return;
  }

  addLog("Getting classroom GPS coordinates...");

  navigator.geolocation.getCurrentPosition(
    (position) => {
      classLat = position.coords.latitude;
      classLng = position.coords.longitude;

      addLog(
        `Classroom Set! (Lat: ${classLat.toFixed(4)}, Lng: ${classLng.toFixed(4)})`,
      );
      alert(
        "Classroom location set! You can now click Step 2 (Start Tracking).",
      );
    },
    (error) => {
      alert(
        "Location not found! Please allow location permission in your browser.",
      );
    },
    { enableHighAccuracy: false },
  );
});

// Haversine Formula: Calculate distance in meters between two GPS coordinates
function getDistanceInMeters(lat1, lng1, lat2, lng2) {
  const R = 6371000; // Earth's radius in meters
  const toRad = (value) => (value * Math.PI) / 180;

  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

// Button 2: Start Live Attendance Tracking
startBtn.addEventListener("click", () => {
  if (classLat === null || classLng === null) {
    alert(
      "Please click the Step 1 button first to set the classroom location!",
    );
    return;
  }

  if (watchId !== null) {
    navigator.geolocation.clearWatch(watchId);
  }

  addLog("Live tracking started...");

  watchId = navigator.geolocation.watchPosition(
    (position) => {
      const userLat = position.coords.latitude;
      const userLng = position.coords.longitude;
      const accuracy = position.coords.accuracy;

      const distance = getDistanceInMeters(
        classLat,
        classLng,
        userLat,
        userLng,
      );

      // Filter out PC/Laptop ISP location jumps
      if (distance > 1000 || accuracy > 500) {
        if (isInside === null || isInside === true) {
          distanceSpan.textContent = "0.0";
          if (isInside !== true) {
            isInside = true;
            statusBox.textContent = "Inside Classroom (Present)";
            statusBox.className = "status inside";
            addLog("ENTRY Registered: Student entered the class.");
          }
          return;
        }
      }

      distanceSpan.textContent = distance.toFixed(1);

      // Check 30-Meter Geofence Condition
      if (distance <= 30) {
        if (isInside !== true) {
          isInside = true;
          statusBox.textContent = "Inside Classroom (Present)";
          statusBox.className = "status inside";
          addLog("ENTRY Registered: Student entered the class.");
        }
      } else {
        // Trigger exit alert only if student was previously inside
        if (isInside === true) {
          isInside = false;
          statusBox.textContent = "Exited Range (Outside 30m)";
          statusBox.className = "status outside";

          const exitMsg = `You have exited the 30m range! Distance: ${distance.toFixed(1)}m`;
          addLog(`EXIT Alert: ${exitMsg}`);
          sendNotification("⚠️ Attendance Alert", exitMsg);
        }
      }
    },
    (error) => {
      addLog("GPS Error: Signal lost or permission denied.");
    },
    {
      enableHighAccuracy: false,
      maximumAge: 30000,
      timeout: 15000,
    },
  );
});
