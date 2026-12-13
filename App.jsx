import React, { useState } from "react";
import "./App.css";

function getSaved(key, fallback) {
  try {
    const value = localStorage.getItem(key);
    return value ? JSON.parse(value) : fallback;
  } catch {
    return fallback;
  }
}

function App() {
  const [role, setRole] = useState("student");

  const [students, setStudents] = useState(() => getSaved("students", []));

  const [campus, setCampus] = useState(() => getSaved("campusLocation", null));

  const [radius, setRadius] = useState(() => getSaved("campusRadius", 100));

  const [records, setRecords] = useState(() =>
    getSaved("attendanceRecords", []),
  );

  const [selectedStudent, setSelectedStudent] = useState("");
  const [newName, setNewName] = useState("");
  const [newRoll, setNewRoll] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  const today = new Date().toLocaleDateString("en-CA");

  const saveRecords = (updated) => {
    setRecords(updated);
    localStorage.setItem("attendanceRecords", JSON.stringify(updated));
  };

  const getLocation = () =>
    new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error("GPS is not supported by this browser."));
        return;
      }

      navigator.geolocation.getCurrentPosition(
        (position) => {
          resolve({
            lat: position.coords.latitude,
            lng: position.coords.longitude,
            accuracy: position.coords.accuracy,
          });
        },
        (error) => {
          const errors = {
            1: "Please allow location permission.",
            2: "Location is unavailable.",
            3: "Location request timed out.",
          };

          reject(new Error(errors[error.code] || "GPS error."));
        },
        {
          enableHighAccuracy: true,
          timeout: 15000,
          maximumAge: 0,
        },
      );
    });

  const distanceBetween = (a, b) => {
    const R = 6371000;
    const toRad = (v) => (v * Math.PI) / 180;

    const dLat = toRad(b.lat - a.lat);
    const dLng = toRad(b.lng - a.lng);

    const x =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;

    return R * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
  };

  // Teacher: Lock campus location
  const lockCampus = async () => {
    setLoading(true);
    setMessage("");

    try {
      const location = await getLocation();

      if (location.accuracy > 100) {
        setMessage("GPS accuracy is low. Please try again.");
        return;
      }

      setCampus(location);

      localStorage.setItem("campusLocation", JSON.stringify(location));

      setMessage("Campus location locked successfully!");
    } catch (error) {
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  };

  // Teacher: Update radius
  const updateRadius = (value) => {
    const newRadius = Number(value);

    setRadius(newRadius);

    localStorage.setItem("campusRadius", JSON.stringify(newRadius));
  };

  // Student: Mark attendance
  const markAttendance = async () => {
    if (!campus) {
      setMessage("Teacher has not locked campus location.");
      return;
    }

    const student = students.find((s) => s.roll === selectedStudent);

    if (!student) {
      setMessage("Please select a student first.");
      return;
    }

    const alreadyMarked = records.some(
      (r) => r.roll === student.roll && r.date === today,
    );

    if (alreadyMarked) {
      setMessage("Attendance already marked today!");
      return;
    }

    setLoading(true);
    setMessage("");

    try {
      const location = await getLocation();

      if (location.accuracy > 100) {
        setMessage("GPS accuracy is insufficient.");
        return;
      }

      const distance = distanceBetween(campus, location);

      if (distance > radius) {
        setMessage(
          `You are ${Math.round(distance)} metres away. Allowed radius is ${radius} metres.`,
        );
        return;
      }

      const record = {
        id: Date.now(),
        name: student.name,
        roll: student.roll,
        date: today,
        time: new Date().toLocaleTimeString(),
        status: "Present",
        distance: Math.round(distance),
      };

      saveRecords([record, ...records]);

      setMessage("Attendance marked successfully!");
    } catch (error) {
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  };

  // Teacher: Add student
  const addStudent = (e) => {
    e.preventDefault();

    const name = newName.trim();
    const roll = newRoll.trim();

    if (!name || !roll) {
      setMessage("Please enter student name and roll number.");
      return;
    }

    if (students.some((s) => s.roll.toLowerCase() === roll.toLowerCase())) {
      setMessage("This roll number already exists.");
      return;
    }

    const updated = [
      ...students,
      {
        id: Date.now(),
        name,
        roll,
      },
    ];

    setStudents(updated);

    localStorage.setItem("students", JSON.stringify(updated));

    setSelectedStudent(roll);
    setNewName("");
    setNewRoll("");

    setMessage("Student added successfully!");
  };

  const todayRecords = records.filter((r) => r.date === today);

  const myRecords = records.filter((r) => r.roll === selectedStudent);

  return (
    <div className="app">
      <aside className="sidebar">
        <h2 className="logo">
          Attend<span>Ease</span>
        </h2>

        <p className="menu-label">MAIN MENU</p>

        <button
          className={role === "student" ? "nav-btn active" : "nav-btn"}
          onClick={() => {
            setRole("student");
            setMessage("");
          }}
        >
          🎓 Student Section
        </button>

        <button
          className={role === "teacher" ? "nav-btn active" : "nav-btn"}
          onClick={() => {
            setRole("teacher");
            setMessage("");
          }}
        >
          👨‍🏫 Teacher Section
        </button>

        <div className="sidebar-bottom">
          <p>Location Based Attendance</p>
          <small>AttendEase v2.0</small>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div>
            <h1>
              {role === "student" ? "Student Dashboard" : "Teacher Dashboard"}
            </h1>
            <p>Location Based Attendance Management</p>
          </div>

          <div className="profile">
            <div className="avatar">{role === "student" ? "S" : "T"}</div>

            <strong>{role === "student" ? "Student" : "Teacher"}</strong>
          </div>
        </header>

        <section className="welcome">
          <div>
            <h2>
              {role === "student"
                ? "Welcome Student! 👋"
                : "Welcome Teacher! 👋"}
            </h2>

            <p>
              {role === "student"
                ? "Check your location and mark attendance."
                : "Manage your campus location and attendance."}
            </p>
          </div>

          <span>{new Date().toLocaleDateString()}</span>
        </section>

        {message && <div className="notification">{message}</div>}

        {/* STUDENT SECTION */}

        {role === "student" && (
          <>
            <section className="stats">
              <div className="stat-card blue">
                <p>Total Students</p>
                <h2>{students.length}</h2>
              </div>

              <div className="stat-card green">
                <p>Present Today</p>
                <h2>{todayRecords.length}</h2>
              </div>

              <div className="stat-card purple">
                <p>My Attendance</p>
                <h2>{myRecords.length}</h2>
              </div>
            </section>

            <section className="panel student-panel">
              <h2>Student Attendance</h2>
              <p>Select your student account to continue.</p>

              <label>Select Student</label>

              <select
                value={selectedStudent}
                onChange={(e) => {
                  setSelectedStudent(e.target.value);
                  setMessage("");
                }}
              >
                <option value="">Select a student</option>

                {students.map((s) => (
                  <option key={s.id} value={s.roll}>
                    {s.name} - {s.roll}
                  </option>
                ))}
              </select>

              <div className="location-box">
                <div className="location-icon">📍</div>

                <div>
                  <h3>Campus Location</h3>
                  <p>
                    {campus
                      ? "Campus location is locked."
                      : "Campus location is not configured."}
                  </p>
                </div>
              </div>

              <div className="radius-info">
                <span>Allowed Attendance Radius</span>
                <strong>{radius} metres</strong>
              </div>

              <button
                className="primary-btn"
                onClick={markAttendance}
                disabled={loading || !campus || !selectedStudent}
              >
                {loading
                  ? "Checking Location..."
                  : "📍 Verify Location & Mark Attendance"}
              </button>

              <p className="privacy-note">
                Location is accessed only when you request attendance.
              </p>
            </section>

            <section className="panel">
              <h2>My Attendance History</h2>

              <div className="table-wrapper">
                <table>
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Time</th>
                      <th>Status</th>
                      <th>Distance</th>
                    </tr>
                  </thead>

                  <tbody>
                    {myRecords.map((r) => (
                      <tr key={r.id}>
                        <td>{r.date}</td>
                        <td>{r.time}</td>
                        <td>
                          <span className="status present">{r.status}</span>
                        </td>
                        <td>{r.distance} m</td>
                      </tr>
                    ))}

                    {myRecords.length === 0 && (
                      <tr>
                        <td colSpan="4">No attendance records found.</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}

        {/* TEACHER SECTION */}

        {role === "teacher" && (
          <>
            <section className="stats">
              <div className="stat-card blue">
                <p>Total Students</p>
                <h2>{students.length}</h2>
              </div>

              <div className="stat-card green">
                <p>Present Today</p>
                <h2>{todayRecords.length}</h2>
              </div>

              <div className="stat-card purple">
                <p>Campus Status</p>
                <h2>{campus ? "Locked" : "Open"}</h2>
              </div>
            </section>

            <section className="panel">
              <h2>📍 Campus Location Lock</h2>
              <p>Set your school or college GPS location.</p>

              <div className="location-box">
                <div className="location-icon">🏫</div>

                <div>
                  <h3>Campus GPS Location</h3>
                  <p>
                    {campus
                      ? `Latitude: ${campus.lat.toFixed(5)}, Longitude: ${campus.lng.toFixed(5)}`
                      : "No campus location locked yet."}
                  </p>
                </div>
              </div>

              <button
                className="primary-btn"
                onClick={lockCampus}
                disabled={loading}
              >
                {loading
                  ? "Getting GPS Location..."
                  : campus
                    ? "🔒 Update Campus Location"
                    : "📍 Lock Current Campus Location"}
              </button>

              <div className="radius-settings">
                <h3>Attendance Radius Settings</h3>
                <p>Choose the allowed distance from campus.</p>

                <select
                  value={radius}
                  onChange={(e) => updateRadius(e.target.value)}
                >
                  <option value="50">50 Metres</option>
                  <option value="100">100 Metres</option>
                  <option value="200">200 Metres</option>
                  <option value="300">300 Metres</option>
                  <option value="500">500 Metres</option>
                </select>
              </div>

              <div className="lock-status">
                <span>Campus Lock Status</span>

                <strong className={campus ? "green-text" : "red-text"}>
                  {campus ? "● ACTIVE" : "● NOT LOCKED"}
                </strong>
              </div>
            </section>

            <section className="panel">
              <h2>➕ Add New Student</h2>

              <form onSubmit={addStudent} className="student-form">
                <label>Student Name</label>

                <input
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Enter student name"
                  required
                />

                <label>Roll Number</label>

                <input
                  value={newRoll}
                  onChange={(e) => setNewRoll(e.target.value)}
                  placeholder="Enter roll number"
                  required
                />

                <button className="primary-btn" type="submit">
                  Add Student
                </button>
              </form>
            </section>

            <section className="panel">
              <h2>Today's Attendance Records</h2>

              <div className="table-wrapper">
                <table>
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th>Roll No.</th>
                      <th>Time</th>
                      <th>Status</th>
                    </tr>
                  </thead>

                  <tbody>
                    {todayRecords.map((r) => (
                      <tr key={r.id}>
                        <td>{r.name}</td>
                        <td>{r.roll}</td>
                        <td>{r.time}</td>
                        <td>
                          <span className="status present">Present</span>
                        </td>
                      </tr>
                    ))}

                    {todayRecords.length === 0 && (
                      <tr>
                        <td colSpan="4">No attendance marked today.</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}

        <footer>© 2026 AttendEase | Location Based Attendance System</footer>
      </main>
    </div>
  );
}

export default App;
