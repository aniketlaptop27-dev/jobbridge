import { Route, Routes } from 'react-router'
import { RequireRole } from './auth/RequireRole'
import { Layout } from './components/Layout'
import { Companies } from './pages/Companies'
import { Employers } from './pages/Employers'
import { Home } from './pages/Home'
import { Jobs } from './pages/Jobs'
import { JobDetail } from './pages/JobDetail'
import { Login } from './pages/Login'
import { MyApplications } from './pages/MyApplications'
import { NotFound } from './pages/NotFound'
import { Register } from './pages/Register'
import { Applicants } from './pages/recruiter/Applicants'
import { Dashboard } from './pages/recruiter/Dashboard'
import { JobFormPage } from './pages/recruiter/JobFormPage'

export function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="jobs" element={<Jobs />} />
        <Route path="companies" element={<Companies />} />
        <Route path="employers" element={<Employers />} />
        <Route path="jobs/:jobId" element={<JobDetail />} />
        <Route path="login" element={<Login />} />
        <Route path="register" element={<Register />} />
        <Route
          path="me/applications"
          element={
            <RequireRole role="candidate">
              <MyApplications />
            </RequireRole>
          }
        />
        <Route path="recruiter">
          <Route
            index
            element={
              <RequireRole role="recruiter">
                <Dashboard />
              </RequireRole>
            }
          />
          <Route
            path="jobs/new"
            element={
              <RequireRole role="recruiter">
                <JobFormPage />
              </RequireRole>
            }
          />
          <Route
            path="jobs/:jobId/edit"
            element={
              <RequireRole role="recruiter">
                <JobFormPage />
              </RequireRole>
            }
          />
          <Route
            path="jobs/:jobId/applicants"
            element={
              <RequireRole role="recruiter">
                <Applicants />
              </RequireRole>
            }
          />
        </Route>
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  )
}
