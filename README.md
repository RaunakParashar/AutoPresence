<div align="center">

# 📍 AutoPresence

**A modern, real-time presence and attendance management web application — rebuilt from Vanilla JavaScript to React + Vite.**

[![React](https://img.shields.io/badge/React-18+-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-Bundler-646CFF?style=for-the-badge&logo=vite&logoColor=white)](https://vitejs.dev/)
[![Firebase](https://img.shields.io/badge/Firebase-Backend-FFCA28?style=for-the-badge&logo=firebase&logoColor=black)](https://firebase.google.com/)
[![JavaScript](https://img.shields.io/badge/JavaScript-ES6+-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)](https://developer.mozilla.org/en-US/docs/Web/JavaScript)

</div>

---

## 📖 Overview

**AutoPresence** simplifies tracking and managing user presence in real time. Originally developed as a vanilla JavaScript prototype, the entire codebase has been re-architected into a modular **React** application powered by **Vite** and **Firebase**.

### 🔄 Why the Rewrite? (Vanilla JS → React)

| Aspect | Vanilla JavaScript (v1) | React + Vite (v2 - Current) |
| :--- | :--- | :--- |
| **Architecture** | Monolithic scripts with direct DOM manipulation | Modular, reusable component-based UI |
| **State Management** | Manual DOM queries & scattered event listeners | Predictable, reactive state updates via React Hooks |
| **Performance** | Full re-renders and manual UI syncing | Virtual DOM diffing & instant Vite HMR |
| **Maintainability** | Tightly coupled logic and markup | Clean separation of concerns and scalable structure |

---

## ✨ Key Features

* ⚡ **Real-Time Sync:** Instant presence updates and data persistence powered by Firebase.
* 🧩 **Modular UI Components:** Clean, reusable React components for effortless feature expansion.
* 📱 **Responsive Design:** Optimized layout across desktop, tablet, and mobile screens.
* 🔐 **Secure Configuration:** Sensitive API credentials isolated via `.env.local` environment variables.

---

## 🛠️ Tech Stack

* **Frontend:** React, JavaScript (ES6+), HTML5, CSS3
* **Build Tool:** Vite
* **Backend & Database:** Firebase
* **Code Quality:** ESLint (`eslint.config.js`)

---

## 📂 Project Structure

```text
AutoPresence/
├── public/                 # Static public assets
├── src/                    # Main React components, logic, and styles
├── .gitignore              # Ignored files (node_modules, .env.local)
├── eslint.config.js        # ESLint rules and configuration
├── index.html              # Base HTML template
├── package.json            # Dependencies and npm scripts
├── package-lock.json       # Locked dependency tree
└── vite.config.js          # Vite bundler configuration
```

---

## 🚀 Getting Started

Follow these steps to set up and run **AutoPresence** locally:

### 1. Clone the Repository
```bash
git clone <your-repository-url>
cd AutoPresence
```

### 2. Install Dependencies
```bash
npm install
```

### 3. Configure Environment Variables
Create a `.env.local` file in the root folder and add your Firebase project credentials:

```env
VITE_FIREBASE_API_KEY=your_api_key_here
VITE_FIREBASE_AUTH_DOMAIN=your_project.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=your_project_id
VITE_FIREBASE_STORAGE_BUCKET=your_project.firebasestorage.app
VITE_FIREBASE_MESSAGING_SENDER_ID=your_sender_id
VITE_FIREBASE_APP_ID=your_app_id
```

### 4. Start the Development Server
```bash
npm run dev
```
Visit `http://localhost:5173` in your browser to view the application.

---

## 📜 Available Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Starts the Vite local development server with HMR |
| `npm run build` | Builds the optimized production bundle into `dist/` |
| `npm run preview` | Previews the production build locally |
| `npm run lint` | Runs ESLint to check for code quality issues |

---

## 🤝 Contributing

Contributions, issues, and feature requests are welcome! Feel free to fork the repository and submit a pull request.

---
