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
// 1. CONFIGURATION
// ==========================================
const CONFIG = {
  WEB3FORMS_KEY: "58fb479f-fec0-4fbf-b9d3-96b208786833",
  SYNC_INTERVAL_MS: 15000, // Firestore sync every 15s
  MIN_DISTANCE_DELTA_M: 3, // Or sync immediately if moved >= 3m
  MAX_GPS_ACCURACY_M: 50, // Reject rough Wi-Fi/IP locations (> 50m error)
  LOCK_CALIBRATION_MS: 6000, // Sample GPS for 6s to get sharpest classroom lock
  TARGET_LOCK_ACCURACY_M: 15, // Stop sampling early if accuracy <= 15m
  OUTSIDE_STREAK_REQUIRED: 2, // 2 consecutive outside readings before alert
  GPS_TIMEOUT_MS: 15000,
  THEME_STORAGE_KEY: "autopresence-theme",
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

// ==========================================
// 2. APP STATE
// ==========================================
const state = {
  currentTeacher: null,
  classroomData: null,
  watchId: null,
  wasInsideClass: false,
  alertLogged: false,
  outsideStreak: 0,
  recentCoords: [], // Sliding window for smoothing indoor GPS jitter
  activeStudentDocId: null,
  lastSyncTime: 0,
  lastSyncedStatus: null,
  lastSyncedDistance: null,
  initialAlertsLoaded: false,
};

// ==========================================
// 3. DOM CACHE
// ==========================================
const $ = (id) => document.getElementById(id);

const dom = {
  themeToggleBtn: $("themeToggleBtn"),
  studentPanel: $("studentPanel"),
  teacherPanel: $("teacherPanel"),
  showStudentBtn: $("showStudentBtn"),
  showTeacherBtn: $("showTeacherBtn"),
  teacherProfileInfo: $("teacherProfileInfo"),
  signOutBtn: $("signOutBtn"),

  setClassLocationBtn: $("setClassLocationBtn"),
  radiusSelect: $("radiusSelect"),
  classCoordsInfo: $("classCoordsInfo"),
  liveLogsBody: $("liveLogsBody"),

  teacherAlertBanner: $("teacherAlertBanner"),
  alertBannerText: $("alertBannerText"),
  dismissAlertBtn: $("dismissAlertBtn"),
  alertHistoryList: $("alertHistoryList"),
  clearAlertsBtn: $("clearAlertsBtn"),

  studentNameInput: $("studentName"),
  studentRollInput: $("studentRoll"),
  startTrackingBtn: $("startTrackingBtn"),
  stopTrackingBtn: $("stopTrackingBtn"),
  liveStatusBox: $("liveStatusBox"),
};

// ==========================================
// 4. UTILITIES
// ==========================================
const HTML_ESCAPE_MAP = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

function escapeHtml(str) {
  return String(str ?? "").replace(/[&<>"']/g, (ch) => HTML_ESCAPE_MAP[ch]);
}

function isValidEmail(str) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(str);
}

function formatTimeNow() {
  return new Date().toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

// Haversine Distance in Meters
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

// Sample multiple GPS pings and return the most accurate coordinate
function getBestGpsFix(onProgress) {
  return new Promise((resolve, reject) => {
    let bestPos = null;
    let lastError = null;
    let settled = false;

    const finish = (watchId, timerId) => {
      if (settled) return;
      settled = true;
      navigator.geolocation.clearWatch(watchId);
      clearTimeout(timerId);
      if (bestPos) resolve(bestPos);
      else reject(lastError || new Error("Unable to get accurate GPS fix."));
    };

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        if (!bestPos || pos.coords.accuracy < bestPos.coords.accuracy) {
          bestPos = pos;
        }
        onProgress?.(Math.round(bestPos.coords.accuracy));

        // Stop early if we already locked a very sharp GPS signal
        if (bestPos.coords.accuracy <= CONFIG.TARGET_LOCK_ACCURACY_M) {
          finish(watchId, timerId);
        }
      },
      (err) => {
        lastError = err;
        if (err.code === 1) {
          // Permission denied -> fail immediately
          finish(watchId, timerId);
        }
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: CONFIG.GPS_TIMEOUT_MS }
    );

    const timerId = setTimeout(
      () => finish(watchId, timerId),
      CONFIG.LOCK_CALIBRATION_MS
    );
  });
}

function playAlertBeep() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = 880;
    gain.gain.value = 0.2;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.35);
    osc.onended = () => ctx.close();
  } catch {
    // Ignore autoplay restriction before user interaction
  }
}

// ==========================================
// 5. THEME & NAVIGATION
// ==========================================
function applyTheme(theme) {
  const isLight = theme === "light";
  document.body.classList.toggle("light-mode", isLight);
  if (dom.themeToggleBtn) {
    dom.themeToggleBtn.textContent = isLight ? "🌙 Dark Mode" : "☀️ Light Mode";
  }
}

applyTheme(localStorage.getItem(CONFIG.THEME_STORAGE_KEY) || "dark");

dom.themeToggleBtn?.addEventListener("click", () => {
  const next = document.body.classList.contains("light-mode") ? "dark" : "light";
  localStorage.setItem(CONFIG.THEME_STORAGE_KEY, next);
  applyTheme(next);
});

function switchView(mode) {
  const isTeacher = mode === "teacher";
  if (dom.studentPanel) dom.studentPanel.style.display = isTeacher ? "none" : "flex";
  if (dom.teacherPanel) dom.teacherPanel.style.display = isTeacher ? "flex" : "none";
  if (dom.showStudentBtn) {
    dom.showStudentBtn.className = isTeacher ? "btn btn-outline" : "btn btn-primary";
  }
  if (dom.showTeacherBtn) {
    dom.showTeacherBtn.className = isTeacher ? "btn btn-primary" : "btn btn-outline";
  }
}

// ==========================================
// 6. AUTHENTICATION
// ==========================================
const wantsTeacherMode =
  new URLSearchParams(window.location.search).get("mode") === "teacher";

onAuthStateChanged(auth, (user) => {
  state.currentTeacher = user;
  if (user) {
    if (dom.teacherProfileInfo) {
      dom.teacherProfileInfo.textContent = `Logged in as: ${user.displayName || "Teacher"} (${user.email})`;
    }
    if (wantsTeacherMode) switchView("teacher");
  } else {
    if (dom.teacherProfileInfo) dom.teacherProfileInfo.textContent = "";
    if (wantsTeacherMode) window.location.href = "login.html";
  }
});

dom.showStudentBtn?.addEventListener("click", () => switchView("student"));

dom.showTeacherBtn?.addEventListener("click", () => {
  if (!state.currentTeacher) {
    window.location.href = "login.html";
    return;
  }
  switchView("teacher");
});

dom.signOutBtn?.addEventListener("click", async () => {
  try {
    await signOut(auth);
  } catch (err) {
    console.error("Sign out error:", err);
  }
  switchView("student");
});

dom.dismissAlertBtn?.addEventListener("click", () => {
  if (dom.teacherAlertBanner) dom.teacherAlertBanner.style.display = "none";
});

// ==========================================
// 7. CLASSROOM GPS SETUP (TEACHER)
// ==========================================
onSnapshot(
  doc(db, "settings", "classroom"),
  (snapshot) => {
    if (!dom.classCoordsInfo) return;
    if (snapshot.exists()) {
      state.classroomData = snapshot.data();
      const accTag = state.classroomData.accuracy
        ? ` • ±${state.classroomData.accuracy}m`
        : "";
      const setBy = state.classroomData.teacherEmail
        ? ` • By ${state.classroomData.teacherEmail}`
        : "";
      dom.classCoordsInfo.textContent = `Active Classroom: ${state.classroomData.lat.toFixed(5)}, ${state.classroomData.lng.toFixed(5)} (Radius: ${state.classroomData.radius}m${accTag})${setBy}`;
    } else {
      state.classroomData = null;
      dom.classCoordsInfo.textContent = "No classroom GPS locked yet.";
    }
  },
  (err) => {
    if (dom.classCoordsInfo) {
      dom.classCoordsInfo.textContent = `Firestore Error: ${err.message}`;
    }
  }
);

dom.setClassLocationBtn?.addEventListener("click", async () => {
  if (!state.currentTeacher) {
    window.location.href = "login.html";
    return;
  }
  if (!navigator.geolocation) {
    alert("Geolocation is not supported by this browser.");
    return;
  }

  const radius = Number(dom.radiusSelect?.value) || 20;
  dom.setClassLocationBtn.disabled = true;
  dom.setClassLocationBtn.textContent = "Calibrating GPS (6s)...";

  try {
    const pos = await getBestGpsFix((bestAcc) => {
      dom.setClassLocationBtn.textContent = `Calibrating (±${bestAcc}m)...`;
    });

    const accuracy = Math.round(pos.coords.accuracy);

    // Warn if teacher is on a laptop/Wi-Fi with poor accuracy
    if (accuracy > CONFIG.MAX_GPS_ACCURACY_M) {
      const proceed = confirm(
        `⚠️ Warning: Current location accuracy is poor (±${accuracy}m) — likely because you are on a laptop or indoors.\n\nFor exact classroom GPS, lock from a mobile phone.\n\nDo you still want to save this location?`
      );
      if (!proceed) return;
    }

    await setDoc(doc(db, "settings", "classroom"), {
      lat: pos.coords.latitude,
      lng: pos.coords.longitude,
      accuracy,
      radius,
      teacherEmail: state.currentTeacher.email,
      teacherName: state.currentTeacher.displayName || "Teacher",
      updatedAt: serverTimestamp(),
    });

    alert(`Classroom locked! Accuracy: ±${accuracy}m | Range: ${radius}m`);
  } catch (err) {
    alert("GPS / Firebase Error: " + err.message);
  } finally {
    dom.setClassLocationBtn.disabled = false;
    dom.setClassLocationBtn.textContent = "Lock Current GPS as Classroom";
  }
});

// ==========================================
// 8. LEAVE ALERT & EMAIL NOTIFICATION
// ==========================================
async function triggerLeaveAlert(studentName, rollId, distance) {
  const timeStr = formatTimeNow();

  await addDoc(collection(db, "alerts"), {
    message: `${studentName} (${rollId}) left the class (${distance}m away)`,
    time: timeStr,
    createdAt: Date.now(),
  });

  if (!CONFIG.WEB3FORMS_KEY || CONFIG.WEB3FORMS_KEY.startsWith("APNI_")) return;

  const recipients = [
    state.classroomData?.teacherEmail,
    isValidEmail(rollId) ? rollId : null,
  ].filter(Boolean);

  try {
    await fetch("https://api.web3forms.com/submit", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        access_key: CONFIG.WEB3FORMS_KEY,
        subject: `🚨 AutoPresence Alert: ${studentName} Left Class`,
        from_name: "AutoPresence System",
        cc: recipients.join(","),
        Teacher: state.classroomData?.teacherName || "Teacher",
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

// ==========================================
// 9. STUDENT LIVE TRACKING ENGINE
// ==========================================
function stopGpsWatcher(statusHtml) {
  if (state.watchId !== null) {
    navigator.geolocation.clearWatch(state.watchId);
    state.watchId = null;
  }
  if (dom.startTrackingBtn) dom.startTrackingBtn.disabled = false;
  if (dom.stopTrackingBtn) dom.stopTrackingBtn.disabled = true;
  if (dom.studentNameInput) dom.studentNameInput.disabled = false;
  if (dom.studentRollInput) dom.studentRollInput.disabled = false;

  state.wasInsideClass = false;
  state.alertLogged = false;
  state.outsideStreak = 0;
  state.recentCoords = [];
  state.lastSyncTime = 0;
  state.lastSyncedStatus = null;
  state.lastSyncedDistance = null;

  if (dom.liveStatusBox && statusHtml) {
    dom.liveStatusBox.innerHTML = statusHtml;
  }
}

async function processAttendanceReading(name, rollId, latitude, longitude, accuracy) {
  if (!state.classroomData) return;

  // Reject noisy laptop/Wi-Fi/cell-tower readings
  if (accuracy > CONFIG.MAX_GPS_ACCURACY_M) {
    if (dom.liveStatusBox) {
      dom.liveStatusBox.innerHTML = `
        Status: <strong style="color:#f59e0b">Inaccurate Location (±${accuracy}m)</strong>
        <br><small style="color:var(--text-muted)">Mobile phone use karein aur Precise Location ON rakhein.</small>
      `;
    }
    return;
  }

  // Smooth out indoor GPS jumps using average of last 3 valid pings
  state.recentCoords.push({ lat: latitude, lng: longitude });
  if (state.recentCoords.length > 3) {
    state.recentCoords.shift();
  }

  const avgLat =
    state.recentCoords.reduce((sum, c) => sum + c.lat, 0) / state.recentCoords.length;
  const avgLng =
    state.recentCoords.reduce((sum, c) => sum + c.lng, 0) / state.recentCoords.length;

  const distance = getDistanceMeters(
    state.classroomData.lat,
    state.classroomData.lng,
    avgLat,
    avgLng
  );

  const isInside = distance <= state.classroomData.radius;
  const statusText = isInside ? "Present" : "Left Class";
  const statusColor = isInside ? "#16a34a" : "#ef4444";
  const gpsDetails = `GPS: ${avgLat.toFixed(5)}, ${avgLng.toFixed(5)} (±${accuracy}m accuracy)`;

  if (dom.liveStatusBox) {
    dom.liveStatusBox.innerHTML = `
      Status: <strong style="color:${statusColor}">${statusText}</strong> (${distance}m from class)
      <br><small style="color:var(--text-muted)">${escapeHtml(gpsDetails)}</small>
    `;
  }

  let shouldTriggerAlert = false;
  if (isInside) {
    state.wasInsideClass = true;
    state.alertLogged = false;
    state.outsideStreak = 0;
  } else if (state.wasInsideClass && !state.alertLogged) {
    state.outsideStreak += 1;
    if (state.outsideStreak >= CONFIG.OUTSIDE_STREAK_REQUIRED) {
      state.alertLogged = true;
      state.wasInsideClass = false;
      state.outsideStreak = 0;
      shouldTriggerAlert = true;
    }
  }

  const now = Date.now();
  const statusChanged = statusText !== state.lastSyncedStatus;
  const movedSignificantly =
    state.lastSyncedDistance === null ||
    Math.abs(distance - state.lastSyncedDistance) >= CONFIG.MIN_DISTANCE_DELTA_M;
  const intervalElapsed = now - state.lastSyncTime >= CONFIG.SYNC_INTERVAL_MS;

  if (!statusChanged && !movedSignificantly && !intervalElapsed && !shouldTriggerAlert) {
    return;
  }

  const sanitizedId = `${name}_${rollId}`
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_|_$/g, "");
  state.activeStudentDocId = sanitizedId || `student_${now}`;

  try {
    await setDoc(doc(db, "attendance", state.activeStudentDocId), {
      name,
      rollId,
      distance,
      status: statusText,
      updatedAt: formatTimeNow(),
    });

    state.lastSyncTime = now;
    state.lastSyncedStatus = statusText;
    state.lastSyncedDistance = distance;

    if (shouldTriggerAlert) {
      await triggerLeaveAlert(name, rollId, distance);
    }
  } catch (err) {
    if (shouldTriggerAlert) {
      state.alertLogged = false;
      state.wasInsideClass = true;
    }
    if (dom.liveStatusBox) {
      dom.liveStatusBox.innerHTML += `<br><small style="color:#ef4444">Sync Error: ${escapeHtml(err.message)}</small>`;
    }
  }
}

dom.startTrackingBtn?.addEventListener("click", () => {
  const name = dom.studentNameInput?.value.trim() || "";
  const rollId = dom.studentRollInput?.value.trim() || "";

  if (!name || !rollId) {
    alert("Enter both Student Name and Roll No / Email.");
    return;
  }
  if (!state.classroomData) {
    alert("Teacher has not locked the classroom location yet.");
    return;
  }
  if (!navigator.geolocation) {
    alert("Geolocation is not supported on this device.");
    return;
  }

  stopGpsWatcher();

  dom.startTrackingBtn.disabled = true;
  if (dom.stopTrackingBtn) dom.stopTrackingBtn.disabled = false;
  if (dom.studentNameInput) dom.studentNameInput.disabled = true;
  if (dom.studentRollInput) dom.studentRollInput.disabled = true;
  if (dom.liveStatusBox) {
    dom.liveStatusBox.innerHTML = `Status: <strong>Acquiring satellite GPS...</strong>`;
  }

  state.watchId = navigator.geolocation.watchPosition(
    async (pos) => {
      if (!state.classroomData) return;
      const { latitude, longitude, accuracy } = pos.coords;
      await processAttendanceReading(
        name,
        rollId,
        latitude,
        longitude,
        Math.round(accuracy)
      );
    },
    (err) => {
      if (err.code === 3) {
        if (dom.liveStatusBox) {
          dom.liveStatusBox.innerHTML = `<span style="color:#f59e0b">GPS signal delayed, retrying...</span>`;
        }
        return;
      }
      stopGpsWatcher(
        `<span style="color:#ef4444">GPS Error: ${escapeHtml(err.message)}</span>`
      );
    },
    { enableHighAccuracy: true, maximumAge: 0, timeout: CONFIG.GPS_TIMEOUT_MS }
  );
});

dom.stopTrackingBtn?.addEventListener("click", async () => {
  const docToUpdate = state.activeStudentDocId;
  stopGpsWatcher(`Status: <strong>Tracking Stopped</strong>`);

  if (docToUpdate) {
    try {
      await setDoc(
        doc(db, "attendance", docToUpdate),
        { status: "Stopped", updatedAt: formatTimeNow() },
        { merge: true }
      );
    } catch (err) {
      console.error("Failed to update stop status:", err);
    }
  }
});

window.addEventListener("pagehide", () => {
  if (state.watchId !== null) {
    navigator.geolocation.clearWatch(state.watchId);
  }
});

// ==========================================
// 10. TEACHER REALTIME LISTENERS
// ==========================================
onSnapshot(collection(db, "attendance"), (snapshot) => {
  if (!dom.liveLogsBody) return;

  if (snapshot.empty) {
    dom.liveLogsBody.innerHTML = `<tr><td colspan="4" class="empty-row">Waiting for student check-ins...</td></tr>`;
    return;
  }

  const records = [];
  snapshot.forEach((docSnap) => records.push(docSnap.data()));

  records.sort((a, b) => {
    if (a.status === b.status) return String(a.name).localeCompare(String(b.name));
    if (a.status === "Left Class") return -1;
    if (b.status === "Left Class") return 1;
    return 0;
  });

  dom.liveLogsBody.innerHTML = records
    .map((d) => {
      const badgeClass = d.status === "Present" ? "badge-active" : "badge-out";
      return `
        <tr>
          <td><strong>${escapeHtml(d.name)}</strong><br><small style="color:var(--text-muted)">${escapeHtml(d.rollId)}</small></td>
          <td>${Number(d.distance) || 0}m</td>
          <td><span class="badge ${badgeClass}">${escapeHtml(d.status)}</span></td>
          <td>${escapeHtml(d.updatedAt || "—")}</td>
        </tr>
      `;
    })
    .join("");
});

onSnapshot(collection(db, "alerts"), (snapshot) => {
  if (!dom.alertHistoryList) return;

  if (snapshot.empty) {
    dom.alertHistoryList.innerHTML = `<li class="empty-row">No leave alerts yet.</li>`;
    state.initialAlertsLoaded = true;
    return;
  }

  const alerts = [];
  snapshot.forEach((docSnap) => alerts.push(docSnap.data()));
  alerts.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

  dom.alertHistoryList.innerHTML = alerts
    .map(
      (a) =>
        `<li><strong>${escapeHtml(a.time)}:</strong> ${escapeHtml(a.message)}</li>`
    )
    .join("");

  if (state.initialAlertsLoaded) {
    snapshot.docChanges().forEach((change) => {
      if (change.type === "added") {
        const latest = change.doc.data();
        if (dom.alertBannerText) {
          dom.alertBannerText.textContent = `🚨 ${latest.message} at ${latest.time}`;
        }
        if (dom.teacherAlertBanner) {
          dom.teacherAlertBanner.style.display = "flex";
        }
        playAlertBeep();
      }
    });
  }

  state.initialAlertsLoaded = true;
});

dom.clearAlertsBtn?.addEventListener("click", async () => {
  dom.clearAlertsBtn.disabled = true;
  try {
    const snapshot = await getDocs(collection(db, "alerts"));
    await Promise.all(snapshot.docs.map((d) => deleteDoc(doc(db, "alerts", d.id))));
    if (dom.teacherAlertBanner) dom.teacherAlertBanner.style.display = "none";
  } catch (err) {
    alert("Error clearing alerts: " + err.message);
  } finally {
    dom.clearAlertsBtn.disabled = false;
  }
});
