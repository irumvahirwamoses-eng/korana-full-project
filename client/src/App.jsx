import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import AppShell from './components/layout/AppShell';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Chat from './pages/Chat';
import Help from './pages/Help';
import Projects from './pages/Projects';
import Roster from './pages/Roster';
import CodeLab from './pages/CodeLab';
import { Spinner } from './components/ui';

function Loading() {
  return (
    <div className="flex h-screen items-center justify-center bg-canvas">
      <Spinner className="h-7 w-7" />
    </div>
  );
}

function RequireAuth({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <Loading />;
  if (!user) return <Navigate to="/login" replace />;
  return children;
}

function RequireAdmin({ children }) {
  const { user } = useAuth();
  if (user?.effectiveRole !== 'admin') return <Navigate to="/" replace />;
  return children;
}

export default function App() {
  const { user } = useAuth();

  return (
    <Routes>
      <Route path="/login" element={user ? <Navigate to="/" replace /> : <Login />} />
      <Route
        path="/"
        element={
          <RequireAuth>
            <AppShell />
          </RequireAuth>
        }
      >
        <Route index element={<Dashboard />} />
        <Route path="chat" element={<Chat />} />
        <Route path="chat/:roomId" element={<Chat />} />
        <Route path="help" element={<Help />} />
        <Route path="projects" element={<Projects />} />
        <Route path="codelab" element={<CodeLab />} />
        <Route
          path="roster"
          element={
            <RequireAdmin>
              <Roster />
            </RequireAdmin>
          }
        />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
