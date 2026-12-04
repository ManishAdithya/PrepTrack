import React, { useEffect } from "react";
import { Routes, Route, Navigate, useLocation } from "react-router-dom";
import { isOutdated, reloadIntoNewVersion } from "./utils/freshBuild.js";
import { AuthProvider } from "./context/AuthContext.jsx";
import { UserProvider } from "./context/UserContext.jsx";
import { ToastProvider } from "./components/ui/Toast.jsx";
import { RequireStudent, RequireAdmin, RequireLogin, RequireOwner } from "./utils/guards.jsx";

import Login from "./pages/Login.jsx";
import Signup from "./pages/Signup.jsx";
import ChangePassword from "./pages/ChangePassword.jsx";
import Welcome from "./pages/Welcome.jsx";
import About from "./pages/About.jsx";
import Feedback from "./pages/Feedback.jsx";
import OwnerDashboard from "./pages/OwnerDashboard.jsx";
import OwnerLayout from "./layouts/OwnerLayout.jsx";
import OwnerAnnouncements from "./pages/OwnerAnnouncements.jsx";

// Student pages
import StudentLayout from "./layouts/StudentLayout.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import Discussions from "./pages/Discussions.jsx";
import DiscussionDetail from "./pages/DiscussionDetail.jsx";
import Leaderboard from "./pages/Leaderboard.jsx";
import Profile from "./pages/Profile.jsx";
import Resources from "./pages/Resources.jsx";

// Admin pages
import AdminLayout from "./layouts/AdminLayout.jsx";
import AdminDashboard from "./pages/admin/AdminDashboard.jsx";
import AdminLeaderboard from "./pages/admin/AdminLeaderboard.jsx";
import AdminAnnouncements from "./pages/admin/AdminAnnouncements.jsx";
import AdminContent from "./pages/admin/AdminContent.jsx";
import AdminStudents from "./pages/admin/AdminStudents.jsx";
import AdminExams from "./pages/admin/AdminExams.jsx";
import AdminSubjects from "./pages/admin/AdminSubjects.jsx";

// When a newer version of PrepTrack is live, switch to it on the next page change
// (a full load of the page the student was going to anyway, so nothing they typed is lost)
function NewVersionReload() {
  const { pathname } = useLocation();
  useEffect(() => {
    if (isOutdated()) reloadIntoNewVersion();
  }, [pathname]);
  return null;
}

export default function App() {
  return (
    <AuthProvider>
      <UserProvider>
        <ToastProvider>
          <NewVersionReload />
          <Routes>
            {/* Public routes */}
            <Route path="/login" element={<Login />} />
            <Route path="/signup" element={<Signup />} />
            <Route path="/about" element={<About />} />

            {/* Signed in: change password (forced right after a CR reset) */}
            <Route element={<RequireLogin />}>
              <Route path="/change-password" element={<ChangePassword />} />
              <Route path="/welcome" element={<Welcome />} />
            </Route>

            {/* STUDENT ROUTES (protected) – the layout stays mounted while pages change */}
            <Route element={<RequireStudent />}>
              <Route element={<StudentLayout />}>
                <Route path="/" element={<Dashboard />} />
                <Route path="/resources" element={<Resources />} />
                <Route path="/discussions" element={<Discussions />} />
                <Route path="/discussions/:id" element={<DiscussionDetail />} />
                <Route path="/leaderboard" element={<Leaderboard />} />
                <Route path="/profile" element={<Profile />} />
                <Route path="/feedback" element={<Feedback />} />
              </Route>
            </Route>

            {/* ADMIN ROUTES (protected) */}
            <Route element={<RequireAdmin />}>
              <Route element={<AdminLayout />}>
                <Route path="/admin" element={<AdminDashboard />} />
                <Route path="/admin/content" element={<AdminContent />} />
                <Route path="/admin/subjects" element={<AdminSubjects />} />
                <Route path="/admin/exams" element={<AdminExams />} />
                <Route path="/admin/students" element={<AdminStudents />} />
                <Route path="/admin/leaderboard" element={<AdminLeaderboard />} />
                <Route path="/admin/announcements" element={<AdminAnnouncements />} />
                <Route path="/admin/feedback" element={<Feedback />} />
              </Route>
            </Route>

            {/* Owner website: the dashboard and the class forum, where the owner posts and replies as the main admin */}
            <Route element={<RequireOwner />}>
              <Route element={<OwnerLayout />}>
                <Route path="/owner" element={<OwnerDashboard />} />
                <Route path="/owner/forum" element={<Discussions />} />
                <Route path="/owner/forum/:id" element={<DiscussionDetail />} />
                <Route path="/owner/announcements" element={<OwnerAnnouncements />} />
              </Route>
            </Route>

            {/* fallback */}
            {/* unknown or removed pages (e.g. old /progress links): home, which sends signed-out visitors to login */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </ToastProvider>
      </UserProvider>
    </AuthProvider>
  );
}
