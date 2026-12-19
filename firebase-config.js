// Firebase konfiguracija projekta: student-planner-4eb3f
export const firebaseConfig = {
  apiKey: "AIzaSyAPvLnlTT96aQIHk7emO6i9OUa_imaavTg",
  authDomain: "student-planner-4eb3f.firebaseapp.com",
  projectId: "student-planner-4eb3f",
  storageBucket: "student-planner-4eb3f.firebasestorage.app",
  messagingSenderId: "366362266097",
  appId: "1:366362266097:web:4804cc6a1fdb8043d61c50",
  measurementId: "G-QFSMT1071J"
};

export function isFirebaseConfigured() {
  return (
    Boolean(firebaseConfig.apiKey) &&
    !firebaseConfig.apiKey.startsWith("YOUR_") &&
    Boolean(firebaseConfig.projectId) &&
    !firebaseConfig.projectId.startsWith("YOUR_")
  );
}
