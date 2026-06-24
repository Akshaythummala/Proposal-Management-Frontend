import React from 'react';
import './App.css';
import { Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ProposalsProvider } from './context/ProposalsContext';
import ProtectedRoute from './components/ProtectedRoute';
import ScrollToTop from './components/ScrollToTop';
import Layout from './layout/Layout.jsx';
import SignIn from './pages/SignIn.jsx';
import ResetPassword from './pages/ResetPassword.jsx';
import Dashboard from './pages/Dashboard.jsx';
import CreateProposal from './pages/CreateProposal.jsx';
import Products from './pages/Products.jsx';
import Analytics from './pages/Analytics.jsx';
import CompanySettings from './pages/CompanySettings.jsx';
import AddUser from './pages/AddUser.jsx';
import SendProposal from './pages/SendProposal.jsx';
import PreviewProposal from './pages/PreviewProposal.jsx';
import ProspectAccess from './pages/ProspectAccess.jsx';
import ProspectViewer from './pages/ProspectViewer.jsx';
import SignComplete from './pages/SignComplete.jsx';

const App = () => {
  return (
    <AuthProvider>
      <ProposalsProvider>
        <ScrollToTop />
        <Routes>
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          {/* Auth routes (no layout) */}
          <Route path="/signin" element={<SignIn />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          {/* Public prospect access routes (no layout, no auth) */}
          <Route path="/ProposalAccess" element={<ProspectAccess />} />
          <Route path="/ProposalAccess/view" element={<ProspectViewer />} />
          <Route path="/prospectview" element={<ProspectViewer />} />
          <Route path="/signing-complete" element={<SignComplete />} />
          <Route element={<ProtectedRoute><Layout /></ProtectedRoute>}>
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/proposals/new" element={<CreateProposal />} />
            <Route path="/proposals/preview" element={<PreviewProposal />} />
            <Route path="/proposals/send" element={<SendProposal />} />
            <Route path="/products" element={<Products />} />
            <Route path="/analytics" element={<Analytics />} />
            <Route path="/company" element={<CompanySettings />} />
            <Route path="/users/add" element={<AddUser />} />
          </Route>
        </Routes>
      </ProposalsProvider>
    </AuthProvider>
  );
};

export default App;