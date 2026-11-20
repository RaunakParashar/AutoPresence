import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  onAuthStateChanged,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { firebaseConfig } from "./firebase.js";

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

// Firebase Auth
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const provider = new GoogleAuthProvider();

const googleLoginBtn = document.getElementById("googleLoginBtn");
const loginStatus = document.getElementById("loginStatus");

onAuthStateChanged(auth, (user) => {
  if (user) {
    loginStatus.style.color = "#16a34a";
    loginStatus.textContent = `Signed in as ${user.email}. Redirecting...`;
    window.location.href = "index.html?mode=teacher";
  }
});

googleLoginBtn.addEventListener("click", async () => {
  googleLoginBtn.disabled = true;
  loginStatus.style.color = "var(--text-muted)";
  loginStatus.textContent = "Opening Google Sign-In...";

  try {
    await signInWithPopup(auth, provider);
  } catch (error) {
    loginStatus.style.color = "#ef4444";
    loginStatus.textContent = "Login failed: " + error.message;
    googleLoginBtn.disabled = false;
  }
});
