import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth,
  onAuthStateChanged,
  signOut,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  getFirestore,
  doc,
  setDoc,
  addDoc,
  onSnapshot,
  collection,
  getDocs,
  deleteDoc,
  serverTimestamp,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { firebaseConfig } from "./firebase.js";

// ==========================================
// 1. WEB3FORMS ACCESS KEY (Paste Your Key Here)
// ==========================================
const WEB3FORMS_KEY = "58fb479f-fec0-4fbf-b9d3-96b208786833";

// Theme Toggle Logic
const themeToggleBtn = document.getElementById("themeToggleBtn");

function applyTheme(theme) {
  const isLight = theme === "light";
  document.body.classList.toggle("light-mode", isLight);
  if (themeToggleBtn) {
    themeToggleBtn.textContent = isLight ? "🌙 Dark Mode" : "☀️ Light Mode";
  }
}

applyTheme(localStorage.getItem("autopresence-theme") || "dark");

if (themeToggleBtn) {
  themeToggleBtn.addEventListener("click", () => {
    const nextTheme = document.body.classList.contains("light-mode")
      ? "dark"
      : "light";
    localStorage.setItem("autopresence-theme", nextTheme);
    applyTheme(nextTheme);
  });
}

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

// App State
let currentTeacher = null;
let classroomData = null;
let watchId = null;
let wasInsideClass = false;
let alertLogged = false;
let initialAlertsLoaded = false;

// DOM Elements
const studentPanel = document.getElementById("studentPanel");
const teacherPanel = document.getElementById("teacherPanel");
const showStudentBtn = document.getElementById("showStudentBtn");
const showTeacherBtn = document.getElementById("showTeacherBtn");
const teacherProfileInfo = document.getElementById("teacherProfileInfo");
const signOutBtn = document.getElementById("signOutBtn");

const setClassLocationBtn = document.getElementById("setClassLocationBtn");
const radiusSelect = document.getElementById("radiusSelect");
const classCoordsInfo = document.getElementById("classCoordsInfo");
const liveLogsBody = document.getElementById("liveLogsBody");

const teacherAlertBanner = document.getElementById("teacherAlertBanner");
const alertBannerText = document.getElementById("alertBannerText");
const dismissAlertBtn = document.getElementById("dismissAlertBtn");
const alertHistoryList = document.getElementById("alertHistoryList");
const clearAlertsBtn = document.getElementById("clearAlertsBtn");

const studentNameInput = document.getElementById("studentName");
const studentRollInput = document.getElementById("studentRoll");
const startTrackingBtn = document.getElementById("startTrackingBtn");
const stopTrackingBtn = document.getElementById("stopTrackingBtn");
const liveStatusBox = document.getElementById("liveStatusBox");

function openStudentView() {
  studentPanel.style.display = "flex";
  teacherPanel.style.display = "none";
  showStudentBtn.className = "btn btn-primary";
  showTeacherBtn.className = "btn btn-outline";
}

function openTeacherView() {
  teacherPanel.style.display = "flex";
  studentPanel.style.display = "none";
  showTeacherBtn.className = "btn btn-primary";
  showStudentBtn.className = "btn btn-outline";
}

// Track Auth Session & Handle ?mode=teacher Redirect
const urlParams = new URLSearchParams(window.location.search);
const wantsTeacherMode = urlParams.get("mode") === "teacher";

onAuthStateChanged(auth, (user) => {
  currentTeacher = user;
  if (user) {
    teacherProfileInfo.textContent = `Logged in as: ${user.displayName || "Teacher"} (${user.email})`;
    if (wantsTeacherMode) {
      openTeacherView();
    }
  } else if (wantsTeacherMode) {
    window.location.href = "login.html";
  }
});

// Mode Switcher Buttons
showStudentBtn.addEventListener("click", () => {
  openStudentView();
});

showTeacherBtn.addEventListener("click", () => {
  if (!currentTeacher) {
    window.location.href = "login.html";
    return;
  }
  openTeacherView();
});

// Teacher Sign Out
signOutBtn.addEventListener("click", async () => {
  try {
    await signOut(auth);
  } catch (err) {
    console.error("Sign out error:", err);
  }
  openStudentView();
});

// Dismiss Alert Banner
dismissAlertBtn.addEventListener("click", () => {
  teacherAlertBanner.style.display = "none";
});

// Built-in Web Audio Beep
function playAlertBeep() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = 880;
    gain.gain.value = 0.2;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.35);
  } catch {
    // Ignore if blocked before user interaction
  }
}

// Haversine Formula: Distance in meters
function getDistanceMeters(lat1, lon1, lat2, lon2) {
  const R = 6371e3;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (char) => {
    const map = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return map[char];
  });
}

// Listen to Saved Classroom Location
onSnapshot(
  doc(db, "settings", "classroom"),
  (snapshot) => {
    if (snapshot.exists()) {
      classroomData = snapshot.data();
      const setBy = classroomData.teacherEmail
        ? ` • Set by ${classroomData.teacherEmail}`
        : "";
      classCoordsInfo.textContent = `Active Classroom: ${classroomData.lat.toFixed(5)}, ${classroomData.lng.toFixed(5)} (Radius: ${classroomData.radius}m)${setBy}`;
    } else {
      classCoordsInfo.textContent = "No classroom GPS locked yet.";
    }
  },
  (err) => {
    classCoordsInfo.textContent = `Firestore Error: ${err.message}`;
  },
);

// Teacher: Lock Current GPS as Classroom
setClassLocationBtn.addEventListener("click", () => {
  if (!currentTeacher) {
    window.location.href = "login.html";
    return;
  }
  if (!navigator.geolocation) {
    alert("Geolocation is not supported by this browser.");
    return;
  }

  const radius = Number(radiusSelect.value);
  setClassLocationBtn.disabled = true;
  setClassLocationBtn.textContent = "Locking GPS...";

  navigator.geolocation.getCurrentPosition(
    async (pos) => {
      try {
        await setDoc(doc(db, "settings", "classroom"), {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          radius,
          teacherEmail: currentTeacher.email,
          teacherName: currentTeacher.displayName || "Teacher",
          updatedAt: serverTimestamp(),
        });
        alert(`Classroom location locked! Range: ${radius}m`);
      } catch (err) {
        alert("Firebase Error: " + err.message);
      } finally {
        setClassLocationBtn.disabled = false;
        setClassLocationBtn.textContent = "Lock Current GPS as Classroom";
      }
    },
    (err) => {
      alert("GPS Error: " + err.message);
      setClassLocationBtn.disabled = false;
      setClassLocationBtn.textContent = "Lock Current GPS as Classroom";
    },
    { enableHighAccuracy: true, maximumAge: 0, timeout: 10000 },
  );
});

// Log Leave Alert into Firestore & Send Email via Web3Forms
async function triggerFirebaseLeaveAlert(studentName, rollId, distance) {
  const timeStr = new Date().toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });

  // 1. Save in Firestore alerts collection
  await addDoc(collection(db, "alerts"), {
    message: `${studentName} (${rollId}) left the class (${distance}m away)`,
    time: timeStr,
    createdAt: Date.now(),
  });

  // 2. Send Email Alert to Teacher (and Student if email provided)
  if (!WEB3FORMS_KEY || WEB3FORMS_KEY.startsWith("APNI_")) return;

  const recipients = [classroomData?.teacherEmail];
  if (rollId.includes("@")) recipients.push(rollId);

  try {
    await fetch("https://api.web3forms.com/submit", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        access_key: WEB3FORMS_KEY,
        subject: `🚨 AutoPresence Alert: ${studentName} Left Class`,
        from_name: "AutoPresence System",
        cc: recipients.filter(Boolean).join(","),
        Teacher: classroomData?.teacherName || "Teacher",
        Student_Name: studentName,
        Roll_or_Email: rollId,
        Distance: `${distance} meters outside classroom`,
        Time: timeStr,
      }),
    });
  } catch (err) {
    console.error("Email alert failed:", err);
  }
}

// Core Attendance Processor
async function processAttendanceReading(name, rollId, distance, gpsDetails) {
  const isInside = distance <= classroomData.radius;
  const statusText = isInside ? "Present" : "Left Class";
  const statusColor = isInside ? "#16a34a" : "#ef4444";
  const studentDocId = `${name}_${rollId}`
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "_");

  liveStatusBox.innerHTML = `
    Status: <strong style="color:${statusColor}">${statusText}</strong> (${distance}m from class)
    <br><small style="color:var(--text-muted)">${gpsDetails}</small>
  `;

  try {
    await setDoc(doc(db, "attendance", studentDocId), {
      name,
      rollId,
      distance,
      status: statusText,
      updatedAt: new Date().toLocaleTimeString("en-IN"),
    });

    if (isInside) {
      wasInsideClass = true;
      alertLogged = false;
    } else if (wasInsideClass && !alertLogged) {
      alertLogged = true;
      wasInsideClass = false;
      await triggerFirebaseLeaveAlert(name, rollId, distance);
    }
  } catch (err) {
    liveStatusBox.innerHTML += `<br><small style="color:#ef4444">Sync Error: ${escapeHtml(err.message)}</small>`;
  }
}

// Student: Start Live GPS Tracking
startTrackingBtn.addEventListener("click", () => {
  const name = studentNameInput.value.trim();
  const rollId = studentRollInput.value.trim();

  if (!name || !rollId) {
    alert("Enter both Student Name and Roll No / Email.");
    return;
  }
  if (!classroomData) {
    alert("Teacher has not locked the classroom location yet.");
    return;
  }
  if (!navigator.geolocation) {
    alert("Geolocation is not supported on this device.");
    return;
  }

  startTrackingBtn.disabled = true;
  stopTrackingBtn.disabled = false;
  studentNameInput.disabled = true;
  studentRollInput.disabled = true;
  liveStatusBox.innerHTML = `Status: <strong>Acquiring live GPS signal...</strong>`;

  watchId = navigator.geolocation.watchPosition(
    async (pos) => {
      const currentLat = pos.coords.latitude;
      const currentLng = pos.coords.longitude;
      const accuracy = Math.round(pos.coords.accuracy);

      const distance = getDistanceMeters(
        classroomData.lat,
        classroomData.lng,
        currentLat,
        currentLng,
      );

      const gpsDetails = `Live GPS: ${currentLat.toFixed(5)}, ${currentLng.toFixed(5)} (±${accuracy}m accuracy)`;
      await processAttendanceReading(name, rollId, distance, gpsDetails);
    },
    (err) => {
      liveStatusBox.innerHTML = `<span style="color:#ef4444">GPS Error: ${escapeHtml(err.message)}</span>`;
      startTrackingBtn.disabled = false;
      stopTrackingBtn.disabled = true;
      studentNameInput.disabled = false;
      studentRollInput.disabled = false;
    },
    { enableHighAccuracy: true, maximumAge: 0, timeout: 10000 },
  );
});

// Student: Stop Tracking
stopTrackingBtn.addEventListener("click", () => {
  if (watchId !== null) {
    navigator.geolocation.clearWatch(watchId);
    watchId = null;
  }
  startTrackingBtn.disabled = false;
  stopTrackingBtn.disabled = true;
  studentNameInput.disabled = false;
  studentRollInput.disabled = false;
  wasInsideClass = false;
  alertLogged = false;
  liveStatusBox.innerHTML = `Status: <strong>Tracking Stopped</strong>`;
});

// Teacher: Live Student Table
onSnapshot(collection(db, "attendance"), (snapshot) => {
  if (snapshot.empty) {
    liveLogsBody.innerHTML = `<tr><td colspan="4" class="empty-row">Waiting for student check-ins...</td></tr>`;
    return;
  }

  liveLogsBody.innerHTML = "";
  snapshot.forEach((docSnap) => {
    const d = docSnap.data();
    const badgeClass = d.status === "Present" ? "badge-active" : "badge-out";
    liveLogsBody.innerHTML += `
      <tr>
        <td><strong>${escapeHtml(d.name)}</strong><br><small style="color:var(--text-muted)">${escapeHtml(d.rollId)}</small></td>
        <td>${d.distance}m</td>
        <td><span class="badge ${badgeClass}">${escapeHtml(d.status)}</span></td>
        <td>${escapeHtml(d.updatedAt || "—")}</td>
      </tr>
    `;
  });
});

// Teacher: Live Leave Alerts Listener
onSnapshot(collection(db, "alerts"), (snapshot) => {
  if (snapshot.empty) {
    alertHistoryList.innerHTML = `<li class="empty-row">No leave alerts yet.</li>`;
    initialAlertsLoaded = true;
    return;
  }

  const alerts = [];
  snapshot.forEach((docSnap) => alerts.push(docSnap.data()));
  alerts.sort((a, b) => b.createdAt - a.createdAt);

  alertHistoryList.innerHTML = alerts
    .map(
      (a) =>
        `<li><strong>${escapeHtml(a.time)}:</strong> ${escapeHtml(a.message)}</li>`,
    )
    .join("");

  if (initialAlertsLoaded) {
    snapshot.docChanges().forEach((change) => {
      if (change.type === "added") {
        const latest = change.doc.data();
        alertBannerText.textContent = `🚨 ${latest.message} at ${latest.time}`;
        teacherAlertBanner.style.display = "flex";
        playAlertBeep();
      }
    });
  }
  initialAlertsLoaded = true;
});

// Teacher: Clear Alert History
clearAlertsBtn.addEventListener("click", async () => {
  clearAlertsBtn.disabled = true;
  try {
    const snapshot = await getDocs(collection(db, "alerts"));
    const deletions = snapshot.docs.map((d) =>
      deleteDoc(doc(db, "alerts", d.id)),
    );
    await Promise.all(deletions);
    teacherAlertBanner.style.display = "none";
  } catch (err) {
    alert("Error clearing alerts: " + err.message);
  } finally {
    clearAlertsBtn.disabled = false;
  }
});
