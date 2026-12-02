import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AppShell } from '@/components/layout/AppShell';
import { HomePage } from '@/components/layout/HomePage';
import { NotFoundPage } from '@/components/layout/NotFoundPage';
import { LibraryPage } from '@/pages/LibraryPage';
import { LearnPage } from '@/pages/LearnPage';
import { AccountPage } from '@/pages/AccountPage';
import { AdminUsersPage } from '@/pages/AdminUsersPage';
import { ProgressPage } from '@/pages/ProgressPage';
import { ReviewPage } from '@/pages/ReviewPage';
import { AuthProvider } from '@/context/AuthContext';
import { LearningProvider } from '@/context/LearningContext';
import { AuthPage } from '@/pages/AuthPage';
import { DraftPage } from '@/pages/DraftPage';
import { PlacementPage } from '@/pages/PlacementPage';

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <LearningProvider>
          <AppShell>
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/auth" element={<AuthPage />} />
              <Route path="/library" element={<LibraryPage />} />
              <Route path="/learn/:courseId/:lessonId" element={<LearnPage />} />
              <Route path="/placement/:courseId" element={<PlacementPage />} />
              <Route path="/progress" element={<ProgressPage />} />
              <Route path="/review" element={<ReviewPage />} />
              <Route path="/draft" element={<DraftPage />} />
              <Route path="/account" element={<AccountPage />} />
              <Route path="/admin/users" element={<AdminUsersPage />} />
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </AppShell>
        </LearningProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
